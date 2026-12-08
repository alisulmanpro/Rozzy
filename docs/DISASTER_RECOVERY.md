# Disaster recovery (Task 18)

## What is where
| Data | Lives in | If lost |
|---|---|---|
| The shop's real data (bills, udhaar, stock, products, customers) | **On each phone** (SQLite). The cloud is a copy | the phone's loss = restore from the cloud copy |
| Cloud copy (`sync_records`, `shops`) | PostgreSQL on the server | restore from the backup (below), or phones push everything again |
| Voice training samples | PostgreSQL (`training_samples`) | nice to have, no recovery needed |
| The model | `nlu/models/` in git (+ `.sha256`) | `git checkout`; the server refuses a model whose hash is wrong |

Good news built into the design: the server is not the only copy. If the whole database is lost, every phone that had
cloud backup on still has its data, and **turning "Abhi sync karein" on a phone sends it all again** after the shop is
registered again (the shop token must be re-created: the first phone shows the new code).

## Backups
- `ops/backup.sh`: `pg_dump` (custom format), checked with `pg_restore --list`, keeps the last 14. Run daily by cron (example inside the script).
- Copy `ops/backups/` off the server (another provider/bucket). A backup on the same disk is not a backup.
- **Recovery point (RPO): up to 24 hours** of cloud-side changes. Phones still hold their own data, so in practice nothing is lost after a resync. Make it hourly if udhaar entries are made from several phones all day.
- **Recovery time (RTO): about 30 minutes** by hand: new VPS, `docker compose up`, `ops/restore.sh`, point DNS.

## Restore drill (do it before you need it)
1. `ops/restore.sh ops/backups/<file>.dump rozzy_restore_test`, it prints how many rows each table got back.
2. Compare with `select count(*) ...` on the live database; then `dropdb rozzy_restore_test`.
Done once on 2026-12-08 on a local PostgreSQL 16: 500 test rows backed up and restored, counts matched, old backups pruned.
**Repeat on the real server, and once a month.**

## If the API server is down
The app keeps working: bills are written on the phone, voice falls back to the offline parser (circuit breaker: after 3 failures
in a row the app stops waiting for the server for 60 s), sync waits and retries. Nothing is lost. See `docs/OFFLINE.md`.

## If a deploy is bad
`docker compose up -d` the previous image tag (tag every release image, see Task 20); database changes are Alembic
migrations, so `alembic downgrade -1` before starting the older image if the migration was the problem.
