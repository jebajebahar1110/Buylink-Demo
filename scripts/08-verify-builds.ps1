param(
    [string]$ApiBaseUrl = 'http://localhost:5000/api/v1',
    [switch]$IncludeMobile
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$pkgRoot = Get-BuyLinkPackageRoot

Write-Host "=== BuyLink Offline Tests & Production Web Builds ===" -ForegroundColor Cyan

Write-Host "`n1. Backend offline tests..."
Push-Location (Join-Path $pkgRoot 'apps\backend')
try {
    & npm test
    if ($LASTEXITCODE -ne 0) { throw "Backend unit/service tests failed ($LASTEXITCODE)" }
    & npm run test:offline-http
    if ($LASTEXITCODE -ne 0) { throw "Backend HTTP tests failed ($LASTEXITCODE)" }
} finally { Pop-Location }

Write-Host "`n2. Admin Web tests, lint, and Vite production build (VITE_API_BASE_URL=$ApiBaseUrl)..."
Push-Location (Join-Path $pkgRoot 'apps\admin-web-integration-2026-11-29\admin-web')
try {
    $env:VITE_API_BASE_URL = $ApiBaseUrl
    & npm test
    if ($LASTEXITCODE -ne 0) { throw "Admin tests failed ($LASTEXITCODE)" }
    & npm run lint
    if ($LASTEXITCODE -ne 0) { throw "Admin lint failed ($LASTEXITCODE)" }
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw "Admin build failed ($LASTEXITCODE)" }
} finally {
    Remove-Item Env:\VITE_API_BASE_URL -ErrorAction SilentlyContinue
    Pop-Location
}

Write-Host "`n3. Supplier Web tests, lint, and Vite production build (VITE_API_BASE_URL=$ApiBaseUrl)..."
Push-Location (Join-Path $pkgRoot 'apps\supplier-web-integration-2026-11-29')
try {
    $env:VITE_API_BASE_URL = $ApiBaseUrl
    & npm test
    if ($LASTEXITCODE -ne 0) { throw "Supplier tests failed ($LASTEXITCODE)" }
    & npm run lint
    if ($LASTEXITCODE -ne 0) { throw "Supplier lint failed ($LASTEXITCODE)" }
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw "Supplier build failed ($LASTEXITCODE)" }
} finally {
    Remove-Item Env:\VITE_API_BASE_URL -ErrorAction SilentlyContinue
    Pop-Location
}

if ($IncludeMobile) {
    Write-Host "`n4. Shop Owner Mobile TypeScript, ESLint, and offline tests..."
    Push-Location (Join-Path $pkgRoot 'apps\shop-owner-mobile-latest\mobile-app')
    try {
        & npx tsc --noEmit
        if ($LASTEXITCODE -ne 0) { throw "Mobile TypeScript check failed ($LASTEXITCODE)" }
        & npm run lint
        if ($LASTEXITCODE -ne 0) { throw "Mobile lint failed ($LASTEXITCODE)" }
        & node --require ./tests/offline-guard.cjs --test (Get-ChildItem tests/*.test.mjs | ForEach-Object { $_.FullName })
        if ($LASTEXITCODE -ne 0) { throw "Mobile tests failed ($LASTEXITCODE)" }
    } finally { Pop-Location }
}

Write-Host "`n[PASS] All verified backend, web$(if ($IncludeMobile) { ' & mobile' } else { '' }) checks + builds succeeded." -ForegroundColor Green
