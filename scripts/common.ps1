$ErrorActionPreference = 'Stop'

function Get-BuyLinkPackageRoot {
    return (Split-Path -Parent $PSScriptRoot)
}

function Find-MariaDbBinDir {
    $candidates = @()
    if ($env:MARIADB_BIN) { $candidates += $env:MARIADB_BIN }
    $candidates += 'C:\xampp\mysql\bin'
    $candidates += (Get-ChildItem 'C:\Program Files\MariaDB*' -Directory -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'bin' })
    $candidates += (Get-ChildItem 'C:\Program Files (x86)\MariaDB*' -Directory -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'bin' })

    foreach ($cmdName in @('mysqld.exe', 'mariadbd.exe')) {
        $found = Get-Command $cmdName -ErrorAction SilentlyContinue
        if ($found) { $candidates += (Split-Path -Parent $found.Source) }
    }

    foreach ($dir in ($candidates | Where-Object { $_ } | Select-Object -Unique)) {
        if (-not (Test-Path $dir)) { continue }
        $daemon = @('mysqld.exe', 'mariadbd.exe') | ForEach-Object { Join-Path $dir $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1
        $client = @('mysql.exe', 'mariadb.exe') | ForEach-Object { Join-Path $dir $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1
        $admin  = @('mysqladmin.exe', 'mariadb-admin.exe') | ForEach-Object { Join-Path $dir $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1
        if ($daemon -and $client -and $admin) {
            return [PSCustomObject]@{
                BinDir    = $dir
                BaseDir   = (Split-Path -Parent $dir)
                Daemon    = $daemon
                Client    = $client
                Admin     = $admin
                InstallDb = (@('mysql_install_db.exe', 'mariadb-install-db.exe') | ForEach-Object { Join-Path $dir $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1)
            }
        }
    }
    throw "MariaDB 10.4+ binaries (mysqld/mariadbd, mysql, mysqladmin) were not found. Install MariaDB 10.4+ or XAMPP, or set `$env:MARIADB_BIN."
}

function Test-TcpPortListening {
    param([int]$Port)
    $conn = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
    return ($null -ne $conn)
}

function Get-ActiveLanIPv4 {
    $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object {
        $_.IPAddress -ne '127.0.0.1' -and
        $_.IPAddress -notlike '169.254.*' -and
        $_.AddressState -eq 'Preferred'
    } | Sort-Object InterfaceMetric
    $wifi = $ips | Where-Object { $_.InterfaceAlias -match 'Wi-Fi|WLAN|Wireless' } | Select-Object -First 1
    if ($wifi) { return $wifi.IPAddress }
    $first = $ips | Select-Object -First 1
    if ($first) { return $first.IPAddress }
    return '127.0.0.1'
}

function ConvertFrom-SecurePlain {
    param([Security.SecureString]$Secure)
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    [System.IO.File]::WriteAllText($Path, $Content, [System.Text.UTF8Encoding]::new($false))
}

function Register-BuyLinkProcess {
    param([string]$Name, [int]$ProcessId, [int]$Port, [string]$ExpectedExecutable, [string]$ExpectedArgument)
    $path = Join-Path (Get-BuyLinkPackageRoot) 'runtime\owned-processes.json'
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction Stop
    if (-not $proc -or -not $proc.ExecutablePath -or -not $proc.CommandLine -or
        $proc.ExecutablePath -ine $ExpectedExecutable -or -not $proc.CommandLine.Contains($ExpectedArgument)) {
        throw "Cannot establish identity of started $Name process $ProcessId; refusing to track it."
    }
    $records = @()
    if (Test-Path -LiteralPath $path) { $records = @((Get-Content -LiteralPath $path -Raw | ConvertFrom-Json) | ForEach-Object { $_ } | Where-Object { $_.name }) }
    if (@($records | Where-Object { $_.name -eq $Name }).Count) { throw "An ownership record for $Name already exists; refusing to overwrite it." }
    $records += [pscustomobject]@{ name=$Name; pid=$ProcessId; port=$Port; executable=$proc.ExecutablePath; command=$proc.CommandLine; created=$proc.CreationDate.ToString('o') }
    Write-Utf8NoBom -Path $path -Content (ConvertTo-Json -InputObject @($records) -Depth 4)
}

function Assert-BuyLinkInspectionAvailable {
    $self = Get-CimInstance Win32_Process -Filter "ProcessId=$PID" -ErrorAction Stop
    if (-not $self.ExecutablePath -or -not $self.CommandLine) { throw 'Process identity inspection unavailable; refusing to launch services.' }
    try { Get-NetTCPConnection -State Listen -ErrorAction Stop | Out-Null }
    catch { throw 'Listener ownership inspection unavailable; refusing to launch services.' }
}

function Assert-BuyLinkProcess {
    param($Record)
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($Record.pid)" -ErrorAction Stop
    if (-not $proc) { throw "Recorded $($Record.name) process no longer exists; ownership cannot be established." }
    if ($proc.ExecutablePath -ine $Record.executable -or $proc.CommandLine -cne $Record.command -or $proc.CreationDate.ToUniversalTime().Ticks -ne ([datetime]$Record.created).ToUniversalTime().Ticks) { throw "Identity mismatch for $($Record.name); refusing action." }
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Record.port -ErrorAction Stop)
    if ($listeners.Count -eq 0 -or @($listeners | Where-Object { $_.OwningProcess -ne $Record.pid }).Count) { throw "Port ownership mismatch for $($Record.name); refusing action." }
}
