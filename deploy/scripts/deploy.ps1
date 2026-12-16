# Deploys the code that is already in place (git pull / copied) on the server.
# Run from an elevated PowerShell in the project folder. Does not touch PMIS v1.
#   .\deploy\scripts\deploy.ps1 -Php C:\laragon\bin\php\php-8.5.13-Win32-vs17-x64\php.exe -ExpectDatabase pmis_stage -SyncPermissions
#
# -ExpectDatabase: the database name you mean to deploy to. The script stops before changing
# anything if .env points somewhere else. The migrations include the one-time Manila time
# shift (see deploy/STAGING-REHEARSAL.md), so a wrong database is a serious mistake; always set it.
param(
    [string]$Php = 'C:\laragon\bin\php\php-8.5\php.exe',
    [string]$Composer = 'C:\laragon\bin\composer\composer.phar',
    [string]$ApacheService = 'Apache2.4',
    [string[]]$Services = @('pmisv2-queue', 'pmisv2-scheduler'),
    [string]$ExpectDatabase = '',
    [switch]$Ssr,
    [switch]$SyncPermissions
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Run { & $args[0] $args[1..($args.Count - 1)]; if ($LASTEXITCODE -ne 0) { throw "Failed: $args" } }

# Checks before anything changes (the site is not put into maintenance mode yet).
Step 'Pre-checks'
if (-not (Test-Path .env)) { throw '.env is missing. Copy deploy\.env.production.example and fill it in.' }
$envLine = Select-String -Path .env -Pattern '^DB_DATABASE=(.*)$' | Select-Object -First 1
if (-not $envLine) { throw 'DB_DATABASE is not set in .env' }
$database = $envLine.Matches[0].Groups[1].Value.Trim().Trim('"')
Write-Host "Database in .env: $database" -ForegroundColor Yellow
if ($ExpectDatabase -ne '' -and $database -ne $ExpectDatabase) {
    throw "STOP: .env points at '$database' but -ExpectDatabase is '$ExpectDatabase'. Nothing was changed."
}
if ($ExpectDatabase -eq '') { Write-Warning 'No -ExpectDatabase given: the script cannot check that this is the database you mean.' }
& $Php -r 'exit(PHP_VERSION_ID >= 80500 ? 0 : 1);'
if ($LASTEXITCODE -ne 0) { throw "$Php is older than PHP 8.5." }
$nodeMajor = [int]((node -v) -replace '^v(\d+)\..*$', '$1')
if ($nodeMajor -lt 22) { throw "Node $nodeMajor is too old: the front-end build needs Node 22 or newer (put it first on PATH for this window)." }
Write-Host "PHP $(& $Php -r 'echo PHP_VERSION;'), Node $(node -v): ok" -ForegroundColor Green

Step 'Maintenance mode on'
Run $Php artisan down --retry=60

try {
    Step 'PHP dependencies'
    Run $Php $Composer install --no-dev --optimize-autoloader --no-interaction

    Step 'Front end'
    Run npm ci
    if ($Ssr) { Run npm run build:ssr } else { Run npm run build }

    Step 'Database (additive migrations only)'
    Run $Php artisan migrate --force

    if ($SyncPermissions) {
        Step 'Permissions'
        Run $Php artisan permissions:sync
    }

    Step 'Caches'
    Run $Php artisan optimize:clear
    Run $Php artisan config:cache
    Run $Php artisan route:cache
    Run $Php artisan view:cache
    Run $Php artisan event:cache
    Run $Php artisan storage:link --force

    Step 'Workers pick up the new code'
    Run $Php artisan queue:restart
    foreach ($name in $Services + $(if ($Ssr) { 'pmisv2-ssr' })) {
        if ($name -and (Get-Service $name -ErrorAction SilentlyContinue)) { Restart-Service $name }
    }

    # Clears OPcache.
    Step "Restart $ApacheService"
    if (Get-Service $ApacheService -ErrorAction SilentlyContinue) {
        Restart-Service $ApacheService
    }
    else {
        Write-Warning "No Windows service named '$ApacheService' (Laragon runs Apache itself). Restart Apache from the Laragon menu now, or OPcache keeps serving the old code."
    }
}
finally {
    Step 'Maintenance mode off'
    & $Php artisan up
}

Write-Host "`nDeployed. Check /up and sign in." -ForegroundColor Green
