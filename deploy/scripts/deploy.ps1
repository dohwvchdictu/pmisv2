# Deploys the code that is already in place (git pull / copied) on the server.
# Run from an elevated PowerShell in the project folder. Does not touch PMIS v1.
#   .\deploy\scripts\deploy.ps1 -Php C:\laragon\bin\php\php-8.5\php.exe -SyncPermissions
# First install (no vendor\ yet): run it with -FirstInstall, or it is detected.
param(
    [string]$Php = 'C:\laragon\bin\php\php-8.5\php.exe',
    [string]$Composer = 'C:\laragon\bin\composer\composer.phar',
    [string]$ApacheService = 'Apache2.4',
    [string[]]$Services = @('pmisv2-queue', 'pmisv2-scheduler'),
    [switch]$Ssr,
    [switch]$SyncPermissions,
    [switch]$FirstInstall
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Run { & $args[0] $args[1..($args.Count - 1)]; if ($LASTEXITCODE -ne 0) { throw "Failed: $args" } }

if (-not (Test-Path $Php)) { throw "PHP not found at $Php (pass -Php)" }
if (-not (Test-Path '.env')) { throw '.env is missing: copy deploy\.env.production.example to .env and fill it in first' }

# The front-end build (Wayfinder Vite plugin) runs a bare `php artisan ...`, so
# the PHP on PATH must be this one (8.5), not whatever Laragon put first.
$env:Path = (Split-Path -Parent $Php) + ';' + $env:Path

if ($FirstInstall -or -not (Test-Path 'vendor\autoload.php')) {
    # artisan (and so maintenance mode) needs vendor\ to exist.
    Step 'First install: PHP dependencies'
    Run $Php $Composer install --no-dev --optimize-autoloader --no-interaction
}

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
    Restart-Service $ApacheService
}
finally {
    Step 'Maintenance mode off'
    & $Php artisan up
}

Write-Host "`nDeployed. Check /up and sign in." -ForegroundColor Green
