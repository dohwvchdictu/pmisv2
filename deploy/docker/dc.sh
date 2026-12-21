#!/usr/bin/env bash
# docker compose for the PMISv2 stack, with the project's .env, from any folder.
#   bash deploy/docker/dc.sh ps
#   bash deploy/docker/dc.sh exec app php artisan about
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
exec docker compose -f "$ROOT/deploy/docker/compose.yaml" --env-file "$ROOT/.env" "$@"
