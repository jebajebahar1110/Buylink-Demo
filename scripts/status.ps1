$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
docker compose ps --all
if ($LASTEXITCODE) { throw 'Could not read Compose status.' }
foreach ($name in 'backend', 'admin', 'supplier') {
    $internal = if ($name -eq 'backend') { 5000 } else { 8080 }
    $path = if ($name -eq 'backend') { '/api/v1/health' } else { '/' }
    $binding = docker compose port $name $internal
    if (!$LASTEXITCODE -and $binding) {
        "$name  http://$($binding -replace '^0\.0\.0\.0:', '127.0.0.1:')$path"
    }
}
