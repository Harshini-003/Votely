$ErrorActionPreference = 'Stop'
$testUrl = $env:VOTELY_TEST_DB_URL
if ($testUrl -notmatch '^jdbc:mysql://(localhost|127\.0\.0\.1):[0-9]{1,5}/votely_[a-zA-Z0-9_]+_test(\?[^\r\n]*)?$') {
    throw 'Set VOTELY_TEST_DB_URL to a dedicated loopback MySQL schema named votely_*_test.'
}
foreach ($name in 'DB_USERNAME', 'DB_PASSWORD', 'DB_MIGRATION_USERNAME', 'DB_MIGRATION_PASSWORD') {
    if (-not [Environment]::GetEnvironmentVariable($name, 'Process')) {
        throw "Configure $name in this terminal before seeding."
    }
}
if ($env:DB_USERNAME -eq 'root' -or $env:DB_MIGRATION_USERNAME -eq 'root' -or
    $env:DB_USERNAME -eq $env:DB_MIGRATION_USERNAME) {
    throw 'Use separate dedicated runtime and migration accounts.'
}
Write-Host 'Creating synthetic fixture data in the dedicated local test schema.'
Push-Location (Join-Path $PSScriptRoot 'backend')
try {
    # Windows PowerShell can surface native stderr as an error record.
    $ErrorActionPreference = 'Continue'
    .\mvnw.cmd -B -ntp '-Dtest=AuthIntegrationTest' clean test
    $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE) { throw "Fixture generation exited with code $LASTEXITCODE." }
    Write-Host 'Demo fixtures created. Test accounts use fictional example.test addresses.'
} finally {
    Pop-Location
}
