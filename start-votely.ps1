param([switch]$NoBrowser, [switch]$LocalMail)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$jobs = @()
$createdSecrets = @()

function Test-TcpPort([string]$Server, [int]$Port) {
    $client = [Net.Sockets.TcpClient]::new()
    try { return $client.ConnectAsync($Server, $Port).Wait(1200) -and $client.Connected }
    catch { return $false }
    finally { $client.Dispose() }
}

function Wait-ForEndpoint([string]$Url, $Job, [int]$Seconds) {
    $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        Receive-Job $Job -ErrorAction Continue
        if ($Job.State -in 'Failed', 'Completed', 'Stopped') {
            throw "Startup stopped before $Url was ready. Review the messages above."
        }
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
            if ($response.StatusCode -eq 200) { return }
        } catch {
            Start-Sleep -Seconds 1
        }
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Timed out waiting for $Url."
}

try {
    foreach ($tool in 'java.exe', 'node.exe', 'npm.cmd') {
        Get-Command $tool -ErrorAction Stop | Out-Null
    }
    $databaseUrl = if ($env:DB_URL) { $env:DB_URL } else { 'jdbc:mysql://localhost:3306/votely' }
    $database = [uri]$databaseUrl.Substring(5)
    $databasePort = if ($database.Port -gt 0) { $database.Port } else { 3306 }
    if (-not (Test-TcpPort $database.Host $databasePort)) {
        throw "MySQL is unreachable at $($database.Host) port $databasePort."
    }
    foreach ($port in 8081, 5173) {
        if (Test-TcpPort 'localhost' $port) { throw "Port $port is already in use." }
    }
    if (-not (Test-Path (Join-Path $root 'frontend/node_modules/.bin/vite.cmd'))) {
        Push-Location (Join-Path $root 'frontend')
        try {
            npm.cmd ci
            if ($LASTEXITCODE) { throw "npm ci exited with code $LASTEXITCODE." }
        } finally { Pop-Location }
    }
    foreach ($name in 'DB_PASSWORD', 'DB_MIGRATION_PASSWORD', 'JWT_SIGNING_KEY') {
        if (-not [Environment]::GetEnvironmentVariable($name, 'Process')) {
            $value = Read-Host "Enter $name" -AsSecureString
            if ($value.Length -eq 0) { throw "$name is required." }
            [Environment]::SetEnvironmentVariable($name, [Net.NetworkCredential]::new('', $value).Password, 'Process')
            $createdSecrets += $name
        }
    }

    $backend = Start-Job -ArgumentList $root, $LocalMail.IsPresent -ScriptBlock {
        param($Path, $EnableLocalMail)
        & (Join-Path $Path 'backend/start-dev.ps1') -LocalMail:$EnableLocalMail
    }
    $jobs += $backend
    Wait-ForEndpoint 'http://localhost:8081/actuator/health' $backend 240

    $frontend = Start-Job -ArgumentList $root -ScriptBlock {
        param($Path)
        Set-Location (Join-Path $Path 'frontend')
        npm.cmd run dev -- --port 5173 --strictPort
        if ($LASTEXITCODE) { throw "Vite exited with code $LASTEXITCODE." }
    }
    $jobs += $frontend
    Wait-ForEndpoint 'http://localhost:5173/' $frontend 45
    Write-Host 'Votely is available at http://localhost:5173 and the API at http://localhost:8081.'
    Write-Host 'Press Ctrl+C in this window to stop this launch.'
    if (-not $NoBrowser) { Start-Process 'http://localhost:5173/' }
    while ($backend.State -eq 'Running' -and $frontend.State -eq 'Running') {
        Receive-Job $jobs -ErrorAction Continue
        Start-Sleep -Seconds 1
    }
    Receive-Job $jobs -ErrorAction Continue
    throw 'A Votely process exited. Review the messages above.'
} finally {
    if ($jobs.Count) {
        $jobs | Stop-Job -ErrorAction SilentlyContinue
        $jobs | Remove-Job -Force -ErrorAction SilentlyContinue
    }
    foreach ($name in $createdSecrets) {
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
    }
}
