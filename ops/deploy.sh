#!/usr/bin/env bash
# Task 20: deploy (or roll back) the backend on the VPS. Run from the repo folder on the server.
#
#   ops/deploy.sh <git-ref>            e.g. ops/deploy.sh v1.2.0   or   ops/deploy.sh main
#   ops/deploy.sh --rollback           go back to the version that ran before the last deploy
#
# Order: backup -> fetch -> build -> migrate -> start -> health check. If the health check fails, the
# previous version is started again. Database migrations are written to be backward compatible
# (add columns/tables, never drop in the same release), so the old code still works on the new schema.
set -euo pipefail
cd "$(dirname "$0")/.."

STATE=.deploy-previous            # the commit that was running before the last deploy (not in git)
HEALTH_URL="${HEALTH_URL:-http://localhost:8000/v1/ready}"
COMPOSE="docker compose"

healthy() {
  for _ in $(seq 1 30); do
    # the api has no published port: ask it from inside the compose network
    if $COMPOSE exec -T api python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://localhost:8000/v1/ready', timeout=3).status==200 else 1)" 2>/dev/null; then
      return 0
    fi
    sleep 2
  done
  return 1
}

start() {
  ROZZY_RELEASE="$(git rev-parse --short HEAD)" $COMPOSE up -d --build --remove-orphans
}

if [ "${1:-}" = "--rollback" ]; then
  [ -f "$STATE" ] || { echo "nothing to roll back to"; exit 1; }
  git checkout --detach "$(cat "$STATE")"
  start
  healthy && echo "rolled back to $(git rev-parse --short HEAD)" || { echo "ROLLBACK FAILED: look at 'docker compose logs api'"; exit 1; }
  exit 0
fi

REF="${1:?usage: ops/deploy.sh <git-ref> | --rollback}"
PREVIOUS="$(git rev-parse HEAD)"

echo "== backup before deploy"
[ -x ops/backup.sh ] && ops/backup.sh || echo "(no backup script run)"

echo "== fetch $REF"
git fetch --tags --prune origin
git checkout --detach "$REF"

echo "== build + migrate + start ($(git rev-parse --short HEAD))"
if start && healthy; then
  echo "$PREVIOUS" > "$STATE"
  echo "deployed $(git rev-parse --short HEAD)"
else
  echo "DEPLOY FAILED: starting the previous version $(echo "$PREVIOUS" | cut -c1-7)"
  git checkout --detach "$PREVIOUS"
  start
  healthy && echo "previous version is back" || echo "previous version is NOT healthy either: check the logs"
  exit 1
fi
