$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
docker compose stop
if ($LASTEXITCODE) { throw 'Compose stop failed.' }
