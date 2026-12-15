# Keeps a Laravel long-running command alive for WinSW (see deploy/winsw/*.xml).
#   -Command queue      php artisan queue:work, recycled hourly or at 512 MB
#   -Command scheduler  php artisan schedule:work
# `queue:restart` after a deploy makes the worker exit; the loop starts a new
# one on the new code. WinSW stopping the service ends this script.
param(
    [Parameter(Mandatory)][ValidateSet('queue', 'scheduler')][string]$Command,
    [string]$Php = 'C:\laragon\bin\php\php-8.5\php.exe'
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))

while ($true) {
    if ($Command -eq 'queue') {
        # 512M: a full-year PMR export needs about 176 MB.
        & $Php -d memory_limit=512M artisan queue:work --memory=512 --max-time=3600 --tries=3 --sleep=3
    } else {
        & $Php artisan schedule:work
    }
    Start-Sleep -Seconds 2
}
