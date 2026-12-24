#!/usr/bin/env bash
# Dump the production database to /opt/pocket-backups, keeping 14 days.
# Run by cron every night and by deploy/deploy.sh before each migration.
# The dump drops each object before recreating it (--clean --if-exists), so
# deploy/README.md's restore works on the live database, not only an empty one.
# The dumps are the owner's only (Phase 7, S4): the VPS is shared with other
# projects and their users, and a dump holds the account rows (and, until
# CD1 step 2, the Phase 6 budget in clear). umask 077 makes each new dump
# 600; the folder is set to 700 each run.
set -euo pipefail
umask 077
DIR="${POCKET_DIR:-/opt/pocket}"
OUT="${POCKET_BACKUP_DIR:-/opt/pocket-backups}"
mkdir -p "$OUT"
# A dump cut off (a reboot, a kill) leaves its .partial, which holds rows too.
# A day old, no backup is still writing it.
find "$OUT" -name 'pocket-*.sql.gz.partial' -mtime +0 -delete
chmod 700 "$OUT"
cd "$DIR"
file="$OUT/pocket-$(date +%Y%m%d-%H%M%S).sql.gz"
# Write to a temporary file and keep it only if pg_dump succeeded, so a failed
# night never leaves an empty dump that looks like a backup.
tmp="$file.partial"
trap 'rm -f "$tmp"' EXIT
# </dev/null: `exec` forwards stdin even with -T. Under deploy.sh the remote
# script itself is stdin (ssh ... bash -s), which pg_dump would swallow.
docker compose -f compose.prod.yml --env-file .env.production exec -T db \
  pg_dump -U pocket -d pocket --clean --if-exists </dev/null | gzip > "$tmp"
mv "$tmp" "$file"
# -mtime counts whole days: +13 is 14 days old or more.
find "$OUT" -name 'pocket-*.sql.gz' -mtime +13 -delete
echo "Backup written: $file"
