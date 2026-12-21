#!/usr/bin/env bash
# Daily dump of the PMIS database from the mysql container, gzipped, to a
# Windows drive (default D:\backups\pmis). Deletes dumps older than RETENTION_DAYS.
#
# Install as a root cron job inside WSL (sudo crontab -e):
#   0 2 * * * bash /opt/pmisv2/deploy/docker/backup-db.sh >> /var/log/pmisv2-backup.log 2>&1
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/mnt/d/backups/pmis}"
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
echo "$(date -Is) Backup OK: $FILE ($(du -h "$FILE" | cut -f1))"
