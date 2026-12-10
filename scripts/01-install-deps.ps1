param(
    [switch]$IncludeMobile,
    [switch]$MissingOnly
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$pkgRoot = Get-BuyLinkPackageRoot

Write-Host "=== BuyLink Dependency Installation ===" -ForegroundColor Cyan
$nodeVer = & node -v
if ($LASTEXITCODE -ne 0) { throw 'Node.js version check failed.' }
$npmVer = & npm.cmd -v
if ($LASTEXITCODE -ne 0) { throw 'npm.cmd version check failed.' }
Write-Host "Node: $nodeVer | npm: $npmVer"

$apps = @(
    'apps\backend',
    'apps\admin-web-integration-2026-11-29\admin-web',
    'apps\supplier-web-integration-2026-11-29'
)
if ($IncludeMobile) { $apps += 'apps\shop-owner-mobile-latest\mobile-app' }

foreach ($rel in $apps) {
    $dir = Join-Path $pkgRoot $rel
    if ($MissingOnly -and (Test-Path (Join-Path $dir 'node_modules\.package-lock.json'))) { continue }
    Write-Host "`n---> Installing dependencies via npm ci in $rel ..." -ForegroundColor Yellow
    Push-Location $dir
    try {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed in $rel with exit $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
}

Write-Host "`n[PASS] Dependencies installed cleanly." -ForegroundColor Green
if (-not $IncludeMobile) {
    Write-Host "Note: apps\shop-owner-mobile-latest\mobile-app was skipped (use -IncludeMobile to install Expo/React Native packages for Expo Go or local EAS staging)."
}
