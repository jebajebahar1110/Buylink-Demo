param(
    [int]$DbPort = 55108,
    [int]$BackendPort = 5000,
    [int]$AdminPort = 5173,
    [int]$SupplierPort = 5174
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$pkgRoot = Get-BuyLinkPackageRoot
$runtimeDir = Join-Path $pkgRoot 'runtime'
Assert-BuyLinkInspectionAvailable
$logDir = Join-Path $runtimeDir 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$backendEnv = Join-Path $pkgRoot 'apps\backend\.env'
if (-not (Test-Path $backendEnv)) {
    throw "Missing apps\backend\.env. Run scripts\02-setup-demo-db.ps1 and scripts\03-configure-env.ps1 first."
}

$ownedFile = Join-Path $runtimeDir 'owned-processes.json'
$nodeExe = (Get-Command node -ErrorAction Stop).Source
foreach ($port in @($BackendPort,$AdminPort,$SupplierPort)) { if (Test-TcpPortListening -Port $port) { throw "Port $port is already in use; refusing to start." } }

# 1. Start MariaDB if not already listening
if (-not (Test-TcpPortListening -Port $DbPort)) {
    $mdb = Find-MariaDbBinDir
    $myIni = Join-Path $runtimeDir "mariadb_$DbPort\my.ini"
    if (-not (Test-Path $myIni)) { throw "Missing $myIni. Run scripts\02-setup-demo-db.ps1 first." }
    Write-Host "Starting MariaDB on 127.0.0.1:$DbPort..."
    $dbProc = Start-Process -FilePath $mdb.Daemon -ArgumentList @("--defaults-file=$myIni", '--standalone') -PassThru -WindowStyle Hidden
    Register-BuyLinkProcess -Name 'mariadb' -ProcessId $dbProc.Id -Port $DbPort -ExpectedExecutable $mdb.Daemon -ExpectedArgument $myIni
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-TcpPortListening -Port $DbPort) { break }
    }
    if (-not (Test-TcpPortListening -Port $DbPort)) { throw "MariaDB failed to listen on port $DbPort." }
} else {
    if (-not (Test-Path $ownedFile)) { throw 'MariaDB listener is not tracked by this package; refusing to connect.' }
    $dbRecord = @(Get-Content $ownedFile -Raw | ConvertFrom-Json | Where-Object { $_.name -eq 'mariadb' -and $_.port -eq $DbPort })
    if ($dbRecord.Count -ne 1) { throw 'MariaDB ownership record missing or ambiguous.' }
    Assert-BuyLinkProcess $dbRecord[0]
}

# 2. Start Backend (with strict DB identity verification inside start-backend-verified.js)
if (Test-TcpPortListening -Port $BackendPort) {
    throw "Port $BackendPort is already in use. Run scripts\05-stop-buylink.ps1 or free port $BackendPort."
}
Write-Host "Starting BuyLink Backend on port $BackendPort..."
$beOut = Join-Path $logDir 'backend.out.log'
$beErr = Join-Path $logDir 'backend.err.log'
$beScript = Join-Path $PSScriptRoot 'start-backend-verified.js'
$beProc = Start-Process -FilePath $nodeExe -ArgumentList @("`"$beScript`"", '--port', "$BackendPort") -WorkingDirectory (Join-Path $pkgRoot 'apps\backend') -RedirectStandardOutput $beOut -RedirectStandardError $beErr -PassThru -WindowStyle Hidden
Register-BuyLinkProcess -Name 'backend' -ProcessId $beProc.Id -Port $BackendPort -ExpectedExecutable $nodeExe -ExpectedArgument $beScript

for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 500
    if ($beProc.HasExited) { throw "Backend exited early. Check $beOut and $beErr" }
    if (Test-TcpPortListening -Port $BackendPort) { break }
}
if (-not (Test-TcpPortListening -Port $BackendPort)) { throw "Backend did not start listening on port $BackendPort." }

# 3. Start Admin Web (:5173)
if (Test-TcpPortListening -Port $AdminPort) { throw "Port $AdminPort is already in use." }
Write-Host "Starting Admin Web on http://localhost:$AdminPort ..."
$admOut = Join-Path $logDir 'admin-web.out.log'
$admErr = Join-Path $logDir 'admin-web.err.log'
$admDir = Join-Path $pkgRoot 'apps\admin-web-integration-2026-11-29\admin-web'
$admScript = Join-Path $admDir 'node_modules\vite\bin\vite.js'
$admProc = Start-Process -FilePath $nodeExe -ArgumentList @("`"$admScript`"", '--host', '127.0.0.1', '--port', "$AdminPort", '--strictPort') -WorkingDirectory $admDir -RedirectStandardOutput $admOut -RedirectStandardError $admErr -PassThru -WindowStyle Hidden
Register-BuyLinkProcess -Name 'adminWeb' -ProcessId $admProc.Id -Port $AdminPort -ExpectedExecutable $nodeExe -ExpectedArgument $admScript

# 4. Start Supplier Web (:5174)
if (Test-TcpPortListening -Port $SupplierPort) { throw "Port $SupplierPort is already in use." }
Write-Host "Starting Supplier Web on http://localhost:$SupplierPort ..."
$supOut = Join-Path $logDir 'supplier-web.out.log'
$supErr = Join-Path $logDir 'supplier-web.err.log'
$supDir = Join-Path $pkgRoot 'apps\supplier-web-integration-2026-11-29'
$supScript = Join-Path $supDir 'node_modules\vite\bin\vite.js'
$supProc = Start-Process -FilePath $nodeExe -ArgumentList @("`"$supScript`"", '--host', '127.0.0.1', '--port', "$SupplierPort", '--strictPort') -WorkingDirectory $supDir -RedirectStandardOutput $supOut -RedirectStandardError $supErr -PassThru -WindowStyle Hidden
Register-BuyLinkProcess -Name 'supplierWeb' -ProcessId $supProc.Id -Port $SupplierPort -ExpectedExecutable $nodeExe -ExpectedArgument $supScript

Start-Sleep -Seconds 3
$lanIp = Get-ActiveLanIPv4
Write-Host "`n=== BuyLink Services Running ===" -ForegroundColor Green
Write-Host "  MariaDB      : 127.0.0.1:$DbPort"
Write-Host "  Backend API  : http://127.0.0.1:$BackendPort/api/v1  (LAN: http://${lanIp}:$BackendPort/api/v1)"
Write-Host "  Admin Web    : http://localhost:$AdminPort"
Write-Host "  Supplier Web : http://localhost:$SupplierPort"
Write-Host "Run scripts\06-health-check.ps1 to verify all endpoints and firewall readiness."
