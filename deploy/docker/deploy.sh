#!/usr/bin/env bash
# Deploys PMISv2 with Docker. Run in Git Bash on the server, from C:\PMIS\app:
#   bash deploy/docker/deploy.sh                      # pull, build, back up, migrate, restart
#   bash deploy/docker/deploy.sh --sync-permissions   # when permissions changed
#   bash deploy/docker/deploy.sh --no-pull            # deploy the code already here
# Before building, the last good image is tagged pmisv2:previous (rollback:
# deploy/README.md, section C). If the migration fails, the site stays in
# maintenance mode; any other failure puts it back up.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
dc() { bash "$ROOT/deploy/docker/dc.sh" "$@"; }
# Run as www-data, so files it creates in the storage volume (e.g. the day's log)
# stay writable for Apache and the queue.
artisan() { dc exec -T -u www-data app php artisan "$@"; }
step() { printf '\n\033[36m== %s\033[0m\n' "$1"; }
export BACKUP_DIR="${BACKUP_DIR:-/c/PMIS/backups}"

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

# pmisv2:good is the image of the last successful deploy. Until there is one,
# take the image the app container is running, once: after a failed deploy that
# container holds the broken image, which must not replace pmisv2:previous.
GOOD=''
if docker image inspect pmisv2:good >/dev/null 2>&1; then
    GOOD=pmisv2:good
elif ! docker image inspect pmisv2:previous >/dev/null 2>&1; then
    APP_ID="$(dc ps -q app)"
    if [ -n "$APP_ID" ]; then
        GOOD="$(docker inspect -f '{{.Image}}' "$APP_ID")"
    fi
fi
if [ -n "$GOOD" ]; then
    step 'Keep the current image as pmisv2:previous'
    docker tag "$GOOD" pmisv2:previous
fi

step 'Build image'
dc build app

step 'Database up'
dc up -d --wait mysql

# 0 = put the site back up on exit; 1 = the new code is running on a database
# that may not be migrated, so keep it down.
KEEP_DOWN=0
site_up() {
    if [ "$KEEP_DOWN" = 1 ]; then
        artisan down --retry=60 || true
        dc stop queue scheduler || true
        printf '\n\033[31mThe deploy failed before the database was migrated. PMIS stays in maintenance mode.\nSee deploy/README.md, section C (Rollback).\033[0m\n' >&2
        return
    fi
    step 'Maintenance mode off'
    artisan up || echo 'Could not run artisan up: check  bash deploy/docker/dc.sh logs app' >&2
}
trap site_up EXIT

if [ -n "$(dc ps -q --status running app)" ]; then
    step 'Maintenance mode on'
    artisan down --retry=60
fi

step 'Back up the database'
# Exit code 3: the local dump is fine, only the NAS copy or clean-up failed. That
# does not stop the deploy; any other failure does.
NAS_FAILED=0
status=0
bash "$ROOT/deploy/docker/backup-db.sh" || status=$?
if [ "$status" = 3 ]; then
    NAS_FAILED=1
elif [ "$status" != 0 ]; then
    exit "$status"
fi

step 'Start containers on the new image'
# The maintenance flag lives in the storage volume, so the new containers stay
# down until the end. Wait for the entrypoint's caches, not the health check.
KEEP_DOWN=1
dc up -d --remove-orphans
for _ in $(seq 1 60); do
    if dc exec -T app test -f bootstrap/cache/config.php 2>/dev/null; then break; fi
    sleep 2
done
dc exec -T app test -f bootstrap/cache/config.php || { echo 'The app container did not start: bash deploy/docker/dc.sh logs app' >&2; exit 1; }

step 'Database (additive migrations only)'
artisan migrate --force
KEEP_DOWN=0

if [ "$SYNC" = 1 ]; then
    step 'Permissions'
    artisan permissions:sync
fi

step 'Queue workers pick up the new code'
artisan queue:restart

docker tag pmisv2:latest pmisv2:good
echo "$(date -Is) $(git rev-parse HEAD)" >> "$BACKUP_DIR/deployed.log"

step 'Remove old images'
docker image prune -f >/dev/null
docker builder prune -f --filter until=168h >/dev/null

printf '\n\033[32mDeployed. Check /up and sign in.\033[0m\n'
if [ "$NAS_FAILED" = 1 ]; then
    printf '\033[33mWARNING: the NAS copy or clean-up of the backup failed (see the message above).\nThe local backup is in %s. See deploy/README.md, B.8.\033[0m\n' "$BACKUP_DIR"
fi
