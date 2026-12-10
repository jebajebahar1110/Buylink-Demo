param(
    [int]$Port = 55108,
    [string]$DbName = 'buylink_dev_test',
    [string]$AppUser = 'buylink_demo_app',
    [string]$AppPassword = '',
    [string]$BackupPath,
    [switch]$ForceReinit
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$pkgRoot = Get-BuyLinkPackageRoot
if ($pkgRoot -match '^\\\\') { throw 'Extract the package to a local drive before database setup; UNC paths are unsupported.' }
Set-Location -LiteralPath $pkgRoot

if ($Port -in @(3306, 3307, 3308)) {
    throw "Port $Port is reserved/protected. Choose an isolated demo port such as 55108."
}
if ($DbName -ne 'buylink_dev_test' -or $AppUser -notmatch '^[a-zA-Z0-9_]+$') {
    throw "DbName and AppUser must contain only alphanumeric/underscore characters."
}

$mdb = Find-MariaDbBinDir
Write-Host "Found MariaDB binaries in: $($mdb.BinDir)" -ForegroundColor Cyan

$dbRuntime = Join-Path $pkgRoot "runtime\mariadb_$Port"
$dataDir = Join-Path $dbRuntime 'data'
$logDir = Join-Path $dbRuntime 'logs'
$runDir = Join-Path $dbRuntime 'run'
$myIni = Join-Path $dbRuntime 'my.ini'
$dumpSql = Join-Path $pkgRoot 'database\buylink_dev_test_snapshot.sql'
if ($BackupPath) { $dumpSql = (Get-Item -LiteralPath $BackupPath -ErrorAction Stop).FullName }

if (-not (Test-Path $dumpSql)) { throw "Missing SQL dump: $dumpSql" }

if ((Test-TcpPortListening -Port $Port)) {
    throw "Port $Port is already listening. Stop the existing MariaDB instance on port $Port (scripts/05-stop-buylink.ps1) before setting up."
}

if ((Test-Path -LiteralPath $dbRuntime) -or $ForceReinit) {
    throw "Refusing to replace an existing runtime or use -ForceReinit. Back up any existing database and explicitly move it aside yourself before a fresh setup. Nothing was deleted."
}
Assert-BuyLinkInspectionAvailable

if (-not $AppPassword) {
    $sec = Read-Host "Enter a new password for MariaDB DML user '$AppUser'@127.0.0.1 (min 8 chars)" -AsSecureString
    $AppPassword = ConvertFrom-SecurePlain $sec
}
if ($AppPassword.Length -lt 8) {
    throw "AppPassword must be at least 8 characters."
}

New-Item -ItemType Directory -Force -Path $dataDir, $logDir, $runDir | Out-Null

# Initialize system tables cleanly
if ($mdb.InstallDb) {
    Write-Host "Initializing clean MariaDB data directory with $($mdb.InstallDb)..."
    & $mdb.InstallDb "--datadir=$dataDir" "--default-user" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Database initialization failed with exit $LASTEXITCODE" }
} else { throw 'MariaDB initialization tool is required; copying another instance system database is forbidden.' }

$iniTemplate = Get-Content (Join-Path $pkgRoot 'config-templates\my-demo-55108.ini.template') -Raw
$iniText = $iniTemplate.
    Replace('__BASEDIR__', ($mdb.BaseDir -replace '\\', '/')).
    Replace('__DATADIR__', ($dataDir -replace '\\', '/')).
    Replace('__PIDFILE__', ((Join-Path $runDir "mysqld_$Port.pid") -replace '\\', '/')).
    Replace('__LOGFILE__', ((Join-Path $logDir 'error.log') -replace '\\', '/')).
    Replace('__PORT__', [string]$Port)
Write-Utf8NoBom -Path $myIni -Content $iniText

Write-Host "Starting isolated MariaDB on 127.0.0.1:$Port..."
$proc = Start-Process -FilePath $mdb.Daemon -ArgumentList @("--defaults-file=`"$myIni`"", '--standalone') -PassThru -WindowStyle Hidden
Register-BuyLinkProcess -Name 'mariadb' -ProcessId $proc.Id -Port $Port -ExpectedExecutable $mdb.Daemon -ExpectedArgument $myIni

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 500
    if ($proc.HasExited) { throw "MariaDB exited prematurely (code $($proc.ExitCode)). Check $logDir\error.log" }
    if (Test-TcpPortListening -Port $Port) { $ready = $true; break }
}
if (-not $ready) { throw "Timed out waiting for MariaDB port $Port." }

$listener = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop)
if ($listener.Count -ne 1 -or $listener[0].OwningProcess -ne $proc.Id -or $listener[0].LocalAddress -ne '127.0.0.1') { throw 'Cannot prove ownership of the loopback MariaDB listener; import refused.' }
$identity = & $mdb.Client --no-defaults --protocol=tcp --host=127.0.0.1 --port=$Port --user=root --batch --raw --skip-column-names -e 'SELECT @@port, @@datadir'
$expectedIdentity = "$Port`t" + ($dataDir -replace '\\','/').TrimEnd('/')
if ($LASTEXITCODE -ne 0 -or (($identity -replace '\\','/').TrimEnd('/')) -ine $expectedIdentity) { throw 'Cannot establish isolated database directory identity; import refused.' }

try {
    Write-Host "Importing snapshot SQL ($dumpSql) into 127.0.0.1:$Port..."
    $clientArgs = @('--no-defaults', '--protocol=tcp', '--host=127.0.0.1', "--port=$Port", '--user=root', '--default-character-set=utf8mb4')
    if ($BackupPath) {
        # Preserve the source dump's trigger definer using a locked local account.
        $definerSql = 'CREATE DATABASE IF NOT EXISTS buylink_dev_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER ''buylink''@''localhost'' ACCOUNT LOCK;'
        & $mdb.Client @clientArgs -e $definerSql
        if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the isolated schema and trigger definer.' }
        $clientArgs += @('--binary-mode', '--one-database', "--database=$DbName")
    }
    $import = Start-Process -FilePath $mdb.Client -ArgumentList $clientArgs -RedirectStandardInput $dumpSql -RedirectStandardError (Join-Path $logDir 'restore.err.log') -PassThru -Wait -WindowStyle Hidden
    if ($import.ExitCode -ne 0) { throw "SQL import failed with exit $($import.ExitCode). See the private restore.err.log." }

    $escapedPwd = $AppPassword.Replace("'", "''")
    $userTemplate = Get-Content (Join-Path $pkgRoot 'database\bootstrap-demo-user.sql.template') -Raw
    $userSql = $userTemplate.Replace('buylink_dev_test', $DbName).Replace('buylink_demo_app', $AppUser).Replace('__APP_PASSWORD__', $escapedPwd)
    if ($BackupPath) { $userSql += "`nGRANT TRIGGER, SELECT ON buylink_dev_test.revoked_tokens TO 'buylink'@'localhost';`n" }
    $tmpSql = Join-Path $dbRuntime 'tmp_grant.sql'
    Write-Utf8NoBom -Path $tmpSql -Content $userSql
    try {
        $grant = Start-Process -FilePath $mdb.Client -ArgumentList ($clientArgs | Select-Object -First 6) -RedirectStandardInput $tmpSql -RedirectStandardError (Join-Path $logDir 'grant.err.log') -PassThru -Wait -WindowStyle Hidden
        if ($grant.ExitCode -ne 0) { throw "User creation/grants failed with exit $($grant.ExitCode). See the private grant.err.log." }
    } finally {
        if (Test-Path $tmpSql) { Remove-Item $tmpSql -Force }
    }

    Write-Host "Verifying restored database tables, migrations, and demo records..."
    $env:DB_HOST = '127.0.0.1'
    $env:DB_PORT = [string]$Port
    $env:DB_NAME = $DbName
    $env:DB_USER = $AppUser
    $env:DB_PASSWORD = $AppPassword
    try {
        & node (Join-Path $PSScriptRoot 'verify-restored-db.js') $(if ($BackupPath) { '--external-backup' })
        if ($LASTEXITCODE -ne 0) { throw "Restored DB verification failed with exit $LASTEXITCODE" }
    } finally {
        Remove-Item Env:\DB_HOST,Env:\DB_PORT,Env:\DB_NAME,Env:\DB_USER,Env:\DB_PASSWORD -ErrorAction SilentlyContinue
    }

    Write-Host "[PASS] Isolated MariaDB restored and verified on 127.0.0.1:$Port / $DbName." -ForegroundColor Green
} catch {
    throw
}
