param([switch]$Preview, [switch]$LocalMail)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
$created = [System.Collections.Generic.List[string]]::new()

function Set-DefaultEnv($name, $value) {
    if (![Environment]::GetEnvironmentVariable($name, 'Process')) {
        [Environment]::SetEnvironmentVariable($name, $value, 'Process')
        $created.Add($name)
    }
}

function Read-MissingSecret($name, $prompt) {
    if (![Environment]::GetEnvironmentVariable($name, 'Process')) {
        $value = [System.Net.NetworkCredential]::new('', (Read-Host $prompt -AsSecureString)).Password
        if (!$value) { throw "$name is required." }
        Set-DefaultEnv $name $value
    }
}

try {
    if ($Preview) {
        .\mvnw.cmd spring-boot:run '-Dspring-boot.run.profiles=preview'
    } else {
        Set-DefaultEnv DB_URL 'jdbc:mysql://localhost:3306/votely?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true'
        Set-DefaultEnv DB_USERNAME 'votely_app'
        Set-DefaultEnv DB_MIGRATION_USERNAME 'votely_migrate'
        Read-MissingSecret DB_PASSWORD 'MySQL runtime password'
        Read-MissingSecret DB_MIGRATION_PASSWORD 'MySQL migration password'
        Read-MissingSecret JWT_SIGNING_KEY 'Base64 JWT signing key'
        if ($LocalMail) { Set-DefaultEnv AUTH_DEV_MAIL 'true' }
        .\mvnw.cmd spring-boot:run '-Dspring-boot.run.profiles=dev'
    }
    if ($LASTEXITCODE -ne 0) { throw "Maven exited with code $LASTEXITCODE" }
} finally {
    foreach ($name in $created) { [Environment]::SetEnvironmentVariable($name, $null, 'Process') }
    Pop-Location
}
