param(
    [int]$DbPort = 55108,
    [string]$DbName = 'buylink_dev_test',
    [string]$DbUser = 'buylink_demo_app',
    [string]$DbPassword = '',
    [string]$LanIp = '',
    [int]$BackendPort = 5000,
    [int]$AdminPort = 5173,
    [int]$SupplierPort = 5174,
    [switch]$LoopbackOnly
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$pkgRoot = Get-BuyLinkPackageRoot

if ($DbPort -in @(3306, 3307, 3308)) {
    throw "Port $DbPort is blocked to avoid contacting protected non-portable databases."
}
if (-not $DbPassword) {
    $sec = Read-Host "Enter password for MariaDB user '$DbUser'@127.0.0.1" -AsSecureString
    $DbPassword = ConvertFrom-SecurePlain $sec
}
if (-not $LanIp) {
    $LanIp = Get-ActiveLanIPv4
}

$proofDest = Join-Path $pkgRoot 'runtime\supplier-proofs'
New-Item -ItemType Directory -Force -Path $proofDest | Out-Null
$proofSource = Join-Path $pkgRoot 'storage\supplier-proofs'
if (Test-Path -LiteralPath $proofSource) { Copy-Item (Join-Path $proofSource '*') $proofDest -Recurse -Force }

$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes)
$jwtSecret = -join ($bytes | ForEach-Object { $_.ToString('x2') })

$backendEnvPath = Join-Path $pkgRoot 'apps\backend\.env'
$backendEnvContent = @"
NODE_ENV=development
PORT=$BackendPort
CORS_ORIGIN=http://localhost:$AdminPort,http://localhost:$SupplierPort,http://127.0.0.1:$AdminPort,http://127.0.0.1:$SupplierPort
DB_HOST=127.0.0.1
DB_PORT=$DbPort
DB_NAME=$DbName
DB_USER=$DbUser
DB_PASSWORD=$DbPassword
DB_DIALECT=mariadb
JWT_SECRET=$jwtSecret
JWT_EXPIRES_IN=1d
SUPPLIER_PROOF_DIRECTORY="$proofDest"
"@
if ($LoopbackOnly) { $backendEnvContent += "`nHOST=127.0.0.1`n" }
Write-Utf8NoBom -Path $backendEnvPath -Content $backendEnvContent

Write-Utf8NoBom -Path (Join-Path $pkgRoot 'apps\admin-web-integration-2026-11-29\admin-web\.env.local') -Content "VITE_API_BASE_URL=http://127.0.0.1:$BackendPort/api/v1`n"
Write-Utf8NoBom -Path (Join-Path $pkgRoot 'apps\supplier-web-integration-2026-11-29\.env.local') -Content "VITE_API_BASE_URL=http://127.0.0.1:$BackendPort/api/v1`n"
Write-Utf8NoBom -Path (Join-Path $pkgRoot 'apps\shop-owner-mobile-latest\mobile-app\.env') -Content "EXPO_PUBLIC_API_URL=http://${LanIp}:$BackendPort/api/v1`n"

Write-Host "[PASS] Environment files written:" -ForegroundColor Green
Write-Host "  - apps\backend\.env (DB=127.0.0.1:${DbPort}/${DbName}, SUPPLIER_PROOF_DIRECTORY=$proofDest)"
Write-Host "  - Admin and Supplier Web API: http://127.0.0.1:$BackendPort/api/v1"
Write-Host "  - Shop Owner Mobile API: http://${LanIp}:$BackendPort/api/v1"
Write-Host "Note: Existing Preview APK artifacts/mobile-apk/buylink-shop-owner-preview-f376ff56.apk targets 192.168.1.119:5000."
