[CmdletBinding()]
param(
    [string]$BackupPath = 'C:\BuyLink-Backups\buylink_dev_test.sql',
    [string]$MariaDbBin = $env:MARIADB_BIN,
    [ValidateRange(1024,65535)][int]$DbPort = 55218,
    [ValidateRange(1024,65535)][int]$BackendPort = 15000,
    [ValidateRange(1024,65535)][int]$AdminPort = 15173,
    [ValidateRange(1024,65535)][int]$SupplierPort = 15174,
    [switch]$ValidateOnly
)

$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$ports = @{ DbPort=$DbPort; BackendPort=$BackendPort; AdminPort=$AdminPort; SupplierPort=$SupplierPort }
if (@($ports.Values | Sort-Object -Unique).Count -ne 4 -or @($ports.Values | Where-Object { $_ -in 3306,3307,3308,5000,5173,5174,55108 }).Count) {
    throw 'Select four distinct ports outside the existing BuyLink and protected ports.'
}
if (!(Test-Path -LiteralPath $BackupPath -PathType Leaf)) {
    throw "SQL backup not found at '$BackupPath'. Place the trusted backup there or supply -BackupPath."
}
$backup = Get-Item -LiteralPath $BackupPath -ErrorAction Stop
if ($backup.PSIsContainer -or $backup.Extension -ine '.sql' -or !$backup.Length) { throw 'BackupPath must point to a nonempty SQL dump file.' }
$schemas = @(Select-String -LiteralPath $backup.FullName -Pattern '^\s*USE\s+', '^\s*CREATE\s+DATABASE\s+' | ForEach-Object Line)
if (!($schemas -match '^\s*USE\s+`?buylink_dev_test`?\s*;\s*$') -or
    @($schemas | Where-Object { $_ -notmatch '^\s*(USE\s+`?buylink_dev_test`?\s*;|CREATE\s+DATABASE\s+(?:/\*!\d+ IF NOT EXISTS\*/\s+|IF NOT EXISTS\s+)?`?buylink_dev_test`?(?:\s|;|$))' }).Count) {
    throw 'Expected a trusted MariaDB dump scoped to buylink_dev_test.'
}
$hash = (Get-FileHash -LiteralPath $backup.FullName -Algorithm SHA256).Hash
$sourceKey = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash(
    [Text.Encoding]::UTF8.GetBytes($source.ToUpperInvariant()))).Replace('-', '').Substring(0, 12)
$stage = Join-Path $env:LOCALAPPDATA "BuyLink-NativeDemo\$sourceKey-$DbPort"
$marker = Join-Path $stage 'native-demo.json'
if ($ValidateOnly) {
    Write-Host "Validated backup and port arguments. Isolated workspace: $stage"
    return
}

. (Join-Path $PSScriptRoot 'common.ps1')
$originalMariaDbBin = $env:MARIADB_BIN
$mutex = New-Object Threading.Mutex($false, "Local\BuyLinkNativeDemo-$sourceKey-$DbPort")
$locked = $false
Push-Location -LiteralPath $source
try {
    try { $locked = $mutex.WaitOne(0) }
    catch [Threading.AbandonedMutexException] { $locked = $true }
    if (!$locked) { throw 'Another launcher is preparing this native demo.' }
    $state = $null
    if (Test-Path -LiteralPath $stage) {
        if (!(Test-Path -LiteralPath $marker)) {
            throw "Incomplete setup exists at $stage. Inspect its private logs, or choose another unused -DbPort to create a separate instance."
        }
        $state = Get-Content -LiteralPath $marker -Raw | ConvertFrom-Json
        if (!$MariaDbBin) { $MariaDbBin = $state.bin }
    }
    $mdb = Find-MariaDbBinDir -MinimumVersion '11.4.0' -BinDir $MariaDbBin
    $env:MARIADB_BIN = $mdb.BinDir
    Get-Command node.exe,npm.cmd,git.exe -ErrorAction Stop | Out-Null
    Assert-BuyLinkInspectionAvailable

    if ($state) {
        if ($state.hash -ne $hash -or $state.bin -ine $mdb.BinDir -or $state.source -ine $source -or
            @($ports.Keys | Where-Object { $state.ports.$_ -ne $ports[$_] }).Count) {
            throw 'The backup, binaries, source path or ports differ from the existing native demo. Use the original arguments or choose a new isolated instance.'
        }
    } else {
        foreach ($port in $ports.Values) {
            if (Test-TcpPortListening -Port $port) { throw "Port $port is occupied. Choose an unused port; existing processes were left alone." }
        }
        $files = @(& git -c core.quotepath=false ls-files -- apps scripts config-templates database)
        if ($LASTEXITCODE -ne 0 -or !$files.Count) { throw 'Could not enumerate the current checkout files.' }
        New-Item -ItemType Directory -Path $stage -ErrorAction Stop | Out-Null
        foreach ($file in $files) {
            $target = Join-Path $stage $file
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
            Copy-Item -LiteralPath (Join-Path $source $file) -Destination $target
        }
        $proofSource = Join-Path $source 'storage\supplier-proofs'
        if (Test-Path -LiteralPath $proofSource) {
            New-Item -ItemType Directory -Path (Join-Path $stage 'storage') | Out-Null
            Copy-Item -LiteralPath $proofSource -Destination (Join-Path $stage 'storage\supplier-proofs') -Recurse
        }
        & (Join-Path $stage 'scripts\01-install-deps.ps1') -IncludeMobile -MissingOnly
        if ((Get-FileHash -LiteralPath $backup.FullName -Algorithm SHA256).Hash -ne $hash) { throw 'The backup changed during setup.' }
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try {
            $secretBytes = New-Object byte[] 32
            $rng.GetBytes($secretBytes)
            $password = [BitConverter]::ToString($secretBytes).Replace('-', '')
        } finally { $rng.Dispose() }
        & (Join-Path $stage 'scripts\02-setup-demo-db.ps1') -Port $DbPort -BackupPath $backup.FullName -AppPassword $password
        & (Join-Path $stage 'scripts\03-configure-env.ps1') @ports -DbPassword $password -LanIp 127.0.0.1 -LoopbackOnly
        Write-Utf8NoBom $marker (ConvertTo-Json -InputObject @{ hash=$hash; ports=$ports; bin=$mdb.BinDir; source=$source })
    }

    & (Join-Path $stage 'scripts\04-start-buylink.ps1') @ports -ResumeOwned
    & (Join-Path $stage 'scripts\06-health-check.ps1') @ports -ExternalBackup
    Write-Host "Admin Web: http://127.0.0.1:$AdminPort | Supplier Web: http://127.0.0.1:$SupplierPort"
    Write-Host "Backend: http://127.0.0.1:$BackendPort/api/v1"
    Write-Host "Shop Owner Mobile over USB: adb reverse tcp:$BackendPort tcp:$BackendPort"
    Write-Host "Run npm.cmd start from $(Join-Path $stage 'apps\shop-owner-mobile-latest\mobile-app') to open Expo."
} catch {
    throw "Native demo failed: $($_.Exception.Message) Isolated workspace: $stage"
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
    $env:MARIADB_BIN = $originalMariaDbBin
    Pop-Location
}
