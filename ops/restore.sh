#!/usr/bin/env bash
# Task 18: restore a backup into a database. Run it on a NEW empty database first (the restore drill).
#   ops/restore.sh ops/backups/rozzy-20261208T030000Z.dump rozzy_restore_test
set -euo pipefail
dump="${1:?usage: restore.sh <dump file> <target database>}"
target="${2:?usage: restore.sh <dump file> <target database>}"
createdb "$target"
pg_restore --no-owner --dbname="$target" "$dump"
for t in shops sync_records training_samples; do
  echo "$t: $(psql -At -d "$target" -c "select count(*) from $t") rows"
done
