param(
    [int]$DbPort = 55108,
    [int]$BackendPort = 5000,
    [int]$AdminPort = 5173,
    [int]$SupplierPort = 5174,
    [switch]$ResumeOwned
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$pkgRoot = Get-BuyLinkPackageRoot
Assert-BuyLinkInspectionAvailable
$runtimeDir = Join-Path $pkgRoot 'runtime'
$logDir = Join-Path $runtimeDir 'logs'
$ownedFile = Join-Path $runtimeDir 'owned-processes.json'
$backendDir = Join-Path $pkgRoot 'apps\backend'
if (!(Test-Path (Join-Path $backendDir '.env'))) { throw 'Missing backend .env. Configure the native environment first.' }

$services = [ordered]@{ mariadb=$DbPort; backend=$BackendPort; adminWeb=$AdminPort; supplierWeb=$SupplierPort }
$ports = @($services.Values)
if (@($ports | Sort-Object -Unique).Count -ne 4 -or @($ports | Where-Object { $_ -lt 1 -or $_ -gt 65535 -or $_ -in 3306,3307,3308 }).Count) {
    throw 'Choose four distinct valid ports outside the protected MariaDB ports.'
}

$records = @()
if (Test-Path -LiteralPath $ownedFile) {
    $records = @((Get-Content -LiteralPath $ownedFile -Raw | ConvertFrom-Json) | Where-Object { $_.name })
}
$active = @{}
foreach ($name in $services.Keys) {
    $port = $services[$name]
    $matching = @($records | Where-Object name -eq $name)
    $listening = Test-TcpPortListening -Port $port
    if ($matching.Count -gt 1 -or ($matching.Count -eq 1 -and $matching[0].port -ne $port)) {
        throw "Ownership record mismatch for $name."
    }
    if ($listening) {
        if ($matching.Count -ne 1 -or ($name -ne 'mariadb' -and !$ResumeOwned)) {
            throw "Port $port is already listening. No process was stopped."
        }
        Assert-BuyLinkProcess $matching[0]
        $active[$name] = $true
    } elseif ($matching.Count) {
        if (!$ResumeOwned -or (Get-CimInstance Win32_Process -Filter "ProcessId=$($matching[0].pid)" -ErrorAction Stop)) {
            throw "Cannot prove that the tracked $name process has exited. No process was stopped."
        }
    }
}
if ($ResumeOwned -and (Test-Path -LiteralPath $ownedFile)) {
    $records = @($records | Where-Object { $active.ContainsKey($_.name) })
    Write-Utf8NoBom $ownedFile (ConvertTo-Json -InputObject $records -Depth 4)
}
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Start-NativeService($Name, $Exe, $Entry, $Arguments, $Directory) {
    $port = $services[$Name]
    if ($active.ContainsKey($Name)) { Write-Host "$Name already running on $port."; return }
    if (Test-TcpPortListening -Port $port) { throw "Port $port became occupied before starting $Name." }
    $process = Start-Process -FilePath $Exe -ArgumentList $Arguments -WorkingDirectory $Directory -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $logDir "$Name.out.log") -RedirectStandardError (Join-Path $logDir "$Name.err.log")
    Register-BuyLinkProcess -Name $Name -ProcessId $process.Id -Port $port -ExpectedExecutable $Exe -ExpectedArgument $Entry
    for ($i = 0; $i -lt 60; $i++) {
        if ($process.HasExited) { throw "$Name exited with code $($process.ExitCode). See $logDir." }
        if (Test-TcpPortListening -Port $port) {
            $record = (Get-Content -LiteralPath $ownedFile -Raw | ConvertFrom-Json) | Where-Object name -eq $Name
            Assert-BuyLinkProcess $record
            Write-Host "$Name listening on 127.0.0.1:$port."
            return
        }
        Start-Sleep -Milliseconds 500
    }
    throw "Timed out waiting for $Name on port $port. See $logDir."
}

if (!$active.ContainsKey('mariadb')) {
    $mdb = Find-MariaDbBinDir
    $ini = Join-Path $runtimeDir "mariadb_$DbPort\my.ini"
    if (!(Test-Path -LiteralPath $ini)) { throw "Missing MariaDB configuration: $ini." }
    Start-NativeService 'mariadb' $mdb.Daemon $ini @("--defaults-file=`"$ini`"", '--standalone') $runtimeDir
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$entry = Join-Path $PSScriptRoot 'start-backend-verified.js'
$backendArgs = @("`"$entry`"", '--port', "$BackendPort")
if ($ResumeOwned) { $backendArgs += '--isolated' }
Start-NativeService 'backend' $node $entry $backendArgs $backendDir

$webDirs = @{
    adminWeb = Join-Path $pkgRoot 'apps\admin-web-integration-2026-11-29\admin-web'
    supplierWeb = Join-Path $pkgRoot 'apps\supplier-web-integration-2026-11-29'
}
foreach ($name in @('adminWeb', 'supplierWeb')) {
    $dir = $webDirs[$name]
    $entry = Join-Path $dir 'node_modules\vite\bin\vite.js'
    Start-NativeService $name $node $entry @("`"$entry`"", '--host', '127.0.0.1', '--port', "$($services[$name])", '--strictPort') $dir
}
