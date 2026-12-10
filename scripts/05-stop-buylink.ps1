param([int]$DbPort = 55108)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$path = Join-Path (Get-BuyLinkPackageRoot) 'runtime\owned-processes.json'
if (-not (Test-Path -LiteralPath $path)) { throw 'No package ownership records exist. Refusing to stop any process.' }
$records = @((Get-Content -LiteralPath $path -Raw | ConvertFrom-Json) | ForEach-Object { $_ } | Where-Object { $_.name })
if (-not $records.Count) { throw 'No package ownership records exist. Refusing to stop any process.' }
$failed = $false
foreach ($name in @('supplierWeb','adminWeb','backend','mariadb')) {
    foreach ($record in @($records | Where-Object { $_.name -eq $name })) {
        try {
            if ($name -eq 'mariadb' -and $record.port -ne $DbPort) { throw 'Recorded database port differs from requested port.' }
            Assert-BuyLinkProcess $record
            if ($name -eq 'mariadb') {
                $mdb = Find-MariaDbBinDir
                & $mdb.Admin --no-defaults --host=127.0.0.1 --port=$DbPort --user=root shutdown
                if ($LASTEXITCODE -ne 0) { throw 'Graceful MariaDB shutdown failed.' }
            } else { Stop-Process -Id $record.pid -ErrorAction Stop }
            $records = @($records | Where-Object { $_.pid -ne $record.pid })
            Write-Utf8NoBom -Path $path -Content (ConvertTo-Json -InputObject @($records) -Depth 4)
            Write-Host "Stopped tracked $name PID $($record.pid)."
        } catch { $failed = $true; Write-Warning "Refused or failed to stop $name : $($_.Exception.Message)" }
    }
}
if ($failed) { throw 'One or more processes could not be safely stopped; ownership records were preserved.' }
