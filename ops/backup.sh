#!/usr/bin/env bash
# Task 18: a daily backup of the Rozzy database (custom pg_dump format), keeping the last 14.
#   ops/backup.sh                         (inside the compose project: docker compose exec -T db ...)
# Cron example (every day 03:00):  0 3 * * *  cd /srv/rozzy && ops/backup.sh >> ops/backup.log 2>&1
# Settings: PGHOST PGPORT PGUSER PGDATABASE (and PGPASSWORD or ~/.pgpass); BACKUP_DIR; KEEP
set -euo pipefail
BACKUP_DIR="${BACKUP_DIR:-$(dirname "$0")/backups}"
KEEP="${KEEP:-14}"
mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/rozzy-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --file="$file" "${PGDATABASE:-rozzy}"
pg_restore --list "$file" > /dev/null          # the file must be readable, or it is not a backup
echo "backup ok: $file ($(du -h "$file" | cut -f1))"
ls -1t "$BACKUP_DIR"/rozzy-*.dump | tail -n +$((KEEP + 1)) | xargs -r rm -f
