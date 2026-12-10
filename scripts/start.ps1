$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
docker compose config --quiet
if ($LASTEXITCODE) { throw 'Invalid Compose configuration. Run setup first.' }
docker compose up --build --wait --wait-timeout 300
if ($LASTEXITCODE) { throw 'Startup failed. Inspect docker compose logs.' }
& (Join-Path $PSScriptRoot 'status.ps1')
