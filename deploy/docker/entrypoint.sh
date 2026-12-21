#!/bin/sh
# Builds Laravel's caches from the container's environment (env_file), then
# runs the container's command (Apache, queue:work or schedule:work).
set -e
cd /var/www/html

artisan() {
    if [ "$(id -u)" = "0" ]; then
        runuser -u www-data -- php artisan "$@"
    else
        php artisan "$@"
    fi
}

if [ -z "$APP_KEY" ]; then
    echo "APP_KEY is empty: set it in .env (see deploy/README.md) and recreate the containers." >&2
    exit 1
fi

# bootstrap/cache is per container; compiled views live in the shared storage
# volume, so only the web container builds them.
artisan config:cache
artisan route:cache
artisan event:cache
if [ "${CACHE_VIEWS:-false}" = "true" ]; then
    artisan view:cache
fi

exec "$@"
