param([int]$DbPort=55108,[int]$BackendPort=5000,[int]$AdminPort=5173,[int]$SupplierPort=5174,[switch]$ExternalBackup)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$root = Get-BuyLinkPackageRoot
$failed = $false
try {
    $envFile = Join-Path $root 'apps\backend\.env'
    if (-not (Test-Path -LiteralPath $envFile)) { throw 'Backend environment file missing; database identity check skipped.' }
    $env:BUYLINK_EXPECTED_DB_PORT = "$DbPort"
    $verifyArgs = @()
    if ($ExternalBackup) { $verifyArgs = @('--external-backup', '--use-env-file') }
    & node (Join-Path $PSScriptRoot 'verify-restored-db.js') @verifyArgs
    if ($LASTEXITCODE -ne 0) { throw "Database identity/record check failed with exit $LASTEXITCODE." }
    Write-Host '[PASS] Database identity and records.'
} catch { $failed = $true; Write-Warning "[FAIL] Database: $($_.Exception.Message)" } finally { Remove-Item Env:\BUYLINK_EXPECTED_DB_PORT -ErrorAction SilentlyContinue }
foreach ($check in @(@('Backend',"http://127.0.0.1:$BackendPort/api/v1/health"), @('Admin',"http://127.0.0.1:$AdminPort"), @('Supplier',"http://127.0.0.1:$SupplierPort"))) {
    try { $result = Invoke-WebRequest -Uri $check[1] -UseBasicParsing -TimeoutSec 5; if ($result.StatusCode -ne 200) { throw "HTTP $($result.StatusCode)" }; Write-Host "[PASS] $($check[0]) HTTP $($result.StatusCode)" }
    catch { $failed = $true; Write-Warning "[FAIL] $($check[0]): $($_.Exception.Message)" }
}
if ($failed) { throw 'One or more required health checks failed or were skipped.' }
