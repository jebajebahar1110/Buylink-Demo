$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
docker compose version
if ($LASTEXITCODE) { throw 'Docker Compose is required.' }
docker info --format '{{.ServerVersion}}'
if ($LASTEXITCODE) { throw 'Start Docker Desktop or Docker Engine first.' }
if (!(Test-Path .env)) { Copy-Item .env.example .env }
$file = (Resolve-Path .env).Path
$content = [IO.File]::ReadAllText($file)
$keys = 'DB_ROOT_PASSWORD|DB_RUNTIME_PASSWORD|DB_MIGRATION_PASSWORD|JWT_SECRET'
if ($content -match "(?m)^($keys)=\r?$") {
    $project = $env:COMPOSE_PROJECT_NAME
    if (!$project -and $content -match '(?m)^COMPOSE_PROJECT_NAME=([a-z0-9_-]+)\r?$') {
        $project = $Matches[1]
    }
    if (!$project) { throw 'Set COMPOSE_PROJECT_NAME in .env.' }
    $volumes = docker volume ls -q --filter label=com.docker.compose.volume=db-data --filter "label=com.docker.compose.project=$project"
    if ($LASTEXITCODE) { throw 'Could not check existing volumes.' }
    if ($volumes) { throw 'A BuyLink database volume exists. Restore its original .env first.' }
    if ($content -match "(?m)^($keys)=[^\r\n]+") { throw 'Fill all four secrets or leave all four empty on a fresh installation.' }
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $content = [regex]::Replace($content, "(?m)^($keys)=\r?$", {
            param($match)
            $bytes = New-Object byte[] 32
            $rng.GetBytes($bytes)
            $match.Groups[1].Value + '=' + ([BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
        })
        [IO.File]::WriteAllText($file, $content)
    } finally { $rng.Dispose() }
}
& (Join-Path $PSScriptRoot 'start.ps1')
