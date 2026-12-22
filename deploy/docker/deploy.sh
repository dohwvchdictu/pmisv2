#!/usr/bin/env bash
# Deploys PMISv2 with Docker. Run in Git Bash on the server, from C:\PMIS\app:
#   bash deploy/docker/deploy.sh                      # pull, build, migrate, restart
#   bash deploy/docker/deploy.sh --sync-permissions   # when permissions changed
#   bash deploy/docker/deploy.sh --no-pull            # deploy the code already here
# The site is put back up even if a step fails.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
dc() { bash "$ROOT/deploy/docker/dc.sh" "$@"; }
# Run as www-data, so files it creates in the storage volume (e.g. the day's log)
# stay writable for Apache and the queue.
artisan() { dc exec -T -u www-data app php artisan "$@"; }
step() { printf '\n\033[36m== %s\033[0m\n' "$1"; }

PULL=1
SYNC=0
for arg in "$@"; do
    case "$arg" in
        --no-pull) PULL=0 ;;
        --sync-permissions) SYNC=1 ;;
        *) echo "Unknown option: $arg" >&2; exit 2 ;;
    esac
done

[ -f .env ] || { echo ".env is missing: copy deploy/docker/.env.docker.example to .env and fill it in" >&2; exit 1; }

if [ "$PULL" = 1 ]; then
    step 'Pull code'
    git pull --ff-only
fi

step 'Build image'
dc build app

step 'Database up'
dc up -d --wait mysql

if [ -n "$(dc ps -q --status running app)" ]; then
    step 'Maintenance mode on'
    artisan down --retry=60
fi

site_up() {
    step 'Maintenance mode off'
    artisan up || echo 'Could not run artisan up: check  bash deploy/docker/dc.sh logs app' >&2
}
trap site_up EXIT

step 'Start containers on the new image'
# The maintenance flag lives in the storage volume, so the new containers stay
# down until the end. /up answers 503 during maintenance, so wait for the
# entrypoint's caches instead of the health check.
dc up -d --remove-orphans
for _ in $(seq 1 60); do
    if dc exec -T app test -f bootstrap/cache/config.php 2>/dev/null; then break; fi
    sleep 2
done
dc exec -T app test -f bootstrap/cache/config.php || { echo 'The app container did not start: bash deploy/docker/dc.sh logs app' >&2; exit 1; }

step 'Database (additive migrations only)'
artisan migrate --force

if [ "$SYNC" = 1 ]; then
    step 'Permissions'
    artisan permissions:sync
fi

step 'Queue workers pick up the new code'
artisan queue:restart

step 'Remove old images'
docker image prune -f >/dev/null

printf '\n\033[32mDeployed. Check /up and sign in.\033[0m\n'
