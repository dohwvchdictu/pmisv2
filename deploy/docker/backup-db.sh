#!/usr/bin/env bash
# Daily dump of the PMIS database from the mysql container, gzipped, to
# C:\PMIS\backups (or BACKUP_DIR), then copied to the NAS (NAS_BACKUP_DIR; set
# it to nothing to skip the copy). Dumps older than RETENTION_DAYS are deleted,
# on the NAS only after the new copy is verified.
#
# Exit code: 0 = all good; 1 = no dump; 3 = the local dump is fine, but the NAS
# copy or the NAS clean-up failed.
#
# The NAS sign-in is not stored here: it is saved in Windows Credential Manager
# for the account that runs this script (deploy/README.md, B.8).
#
# Runs in Git Bash from the Task Scheduler task "PMISv2 DB Backup" (see
# deploy/README.md, B.8). By hand: bash deploy/docker/backup-db.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/c/PMIS/backups}"
NAS_DIR="${NAS_BACKUP_DIR-//192.168.100.40/db-backup/pmisv2-docker}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

DB="$(grep -E '^DB_DATABASE=' "$ROOT/.env" | cut -d= -f2- | tr -d '"\r')"
FILE="$BACKUP_DIR/${DB}_$(date +%Y%m%d_%H%M%S).sql.gz"
mkdir -p "$BACKUP_DIR"

# The root password stays inside the container (MYSQL_ROOT_PASSWORD).
if ! bash "$ROOT/deploy/docker/dc.sh" exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --routines --triggers --no-tablespaces "$MYSQL_DATABASE"' | gzip > "$FILE"; then
    rm -f "$FILE"
    echo "$(date -Is) Backup FAILED" >&2
    exit 1
fi

if [ "$(gzip -dc "$FILE" | head -c 1024 | wc -c)" -eq 0 ]; then
    rm -f "$FILE"
    echo "$(date -Is) Backup FAILED (empty dump)" >&2
    exit 1
fi

find "$BACKUP_DIR" -name "${DB}_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
SIZE="$(du -h "$FILE" | cut -f1)"

if [ -z "$NAS_DIR" ]; then
    echo "$(date -Is) Backup OK: $FILE ($SIZE)"
    exit 0
fi

nas_failed() {
    echo "$(date -Is) NAS copy FAILED: $1. The local backup is OK: $FILE ($SIZE)" >&2
    exit 3
}

# Every step on the share has a time limit: deploy.sh runs this script while the
# site is in maintenance mode, and an unreachable share must not hold it there.
# The folder is created once by hand; a wrong path is an error, not a new folder.
timeout 60 test -d "$NAS_DIR" || nas_failed "cannot open $NAS_DIR (NAS off, sign-in missing or folder missing)"

# Copy under a temporary name, so a half-copied file never looks like a backup.
NAS_FILE="$NAS_DIR/$(basename "$FILE")"
PART="$NAS_FILE.part"
discard_part() {
    timeout 60 rm -f "$PART" || true
    nas_failed "$1"
}
timeout 300 cp "$FILE" "$PART" || discard_part "could not copy to $NAS_DIR"
LOCAL_BYTES="$(stat -c %s "$FILE")"
NAS_BYTES="$(timeout 60 stat -c %s "$PART")" || discard_part 'could not read the size of the copy'
[ "$NAS_BYTES" = "$LOCAL_BYTES" ] || discard_part "the copy is incomplete ($NAS_BYTES of $LOCAL_BYTES bytes)"
timeout 300 cmp -s "$FILE" "$PART" || discard_part 'the copy differs from the local file'
timeout 60 mv -f "$PART" "$NAS_FILE" || discard_part 'could not rename the copy'

echo "$(date -Is) Backup OK: $FILE ($SIZE) - copied to $NAS_FILE"

# Same retention as the local folder, but only for files named like our dumps.
STAMP='[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]_[0-9][0-9][0-9][0-9][0-9][0-9]'
if [ -n "$DB" ] && ! timeout 120 find "$NAS_DIR" -maxdepth 1 -type f -name "${DB}_${STAMP}.sql.gz" -mtime +"$RETENTION_DAYS" -delete; then
    echo "$(date -Is) NAS clean-up FAILED: old files may remain in $NAS_DIR" >&2
    exit 3
fi
