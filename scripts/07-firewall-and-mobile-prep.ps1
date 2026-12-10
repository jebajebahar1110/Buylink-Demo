param(
    [int]$BackendPort = 5000,
    [string]$LanIp = '',
    [switch]$ApplyFirewallRule,
    [switch]$UpdateMobileEasProfile
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$pkgRoot = Get-BuyLinkPackageRoot

if (-not $LanIp) { $LanIp = Get-ActiveLanIPv4 }
$apiUrl = "http://${LanIp}:${BackendPort}/api/v1"

Write-Host "=== Mobile & LAN Network Preparation ===" -ForegroundColor Cyan
Write-Host "Target LAN IPv4 : $LanIp"
Write-Host "Target API URL  : $apiUrl"

$mobileEnv = Join-Path $pkgRoot 'apps\shop-owner-mobile-latest\mobile-app\.env'
Write-Utf8NoBom -Path $mobileEnv -Content "EXPO_PUBLIC_API_URL=$apiUrl"
Write-Host "Updated apps\shop-owner-mobile-latest\mobile-app\.env -> $apiUrl"

if ($UpdateMobileEasProfile) {
    $easPath = Join-Path $pkgRoot 'apps\shop-owner-mobile-latest\mobile-app\eas.json'
    $eas = Get-Content $easPath -Raw | ConvertFrom-Json
    $eas.build.preview.env.EXPO_PUBLIC_API_URL = $apiUrl
    Write-Utf8NoBom -Path $easPath -Content ($eas | ConvertTo-Json -Depth 10)
    Write-Host "Updated apps\shop-owner-mobile-latest\mobile-app\eas.json preview.env.EXPO_PUBLIC_API_URL -> $apiUrl"
}

if ($ApplyFirewallRule) {
    Write-Host "Applying Windows Defender Firewall inbound Allow rule on TCP $BackendPort (requires Administrator)..."
    New-NetFirewallRule -DisplayName "BuyLink Backend API ($BackendPort)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $BackendPort -Profile Private,Domain | Out-Null
    Write-Host "[PASS] Firewall Allow rule created. Also ensure no Node.js Block rule overrides your active Wi-Fi profile." -ForegroundColor Green
} else {
    Write-Host "`nIf the mobile phone cannot reach $apiUrl/health from its browser:" -ForegroundColor Yellow
    Write-Host "  1. Switch Wi-Fi network profile to Private (Windows Settings -> Network -> Properties)."
    Write-Host "  2. Run PowerShell as Administrator with: .\scripts\07-firewall-and-mobile-prep.ps1 -ApplyFirewallRule"
    Write-Host "  3. Ask the network administrator to review any conflicting firewall rules."
}

Write-Host "`nMobile Connection Options:"
Write-Host "  Option A (Zero Rebuild - Static IP): Configure new laptop LAN IP as 192.168.1.119 and install artifacts\mobile-apk\buylink-shop-owner-preview-f376ff56.apk."
Write-Host "  Option B (Zero Rebuild - Expo Go SDK 58): Run '.\scripts\01-install-deps.ps1 -IncludeMobile' then 'cd apps\shop-owner-mobile-latest\mobile-app; npx expo start --clear'."
Write-Host "  Option C (New Preview APK for $LanIp): Run with -UpdateMobileEasProfile, then stage apps\shop-owner-mobile-latest\mobile-app cleanly and run 'EAS_NO_VCS=1 npx eas-cli build --platform android --profile preview'."
