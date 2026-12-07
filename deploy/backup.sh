#!/usr/bin/env bash
# Dump the production database to /opt/pocket-backups, keeping 14 days.
set -euo pipefail
DIR="${POCKET_DIR:-/opt/pocket}"
OUT="${POCKET_BACKUP_DIR:-/opt/pocket-backups}"
mkdir -p "$OUT"
cd "$DIR"
file="$OUT/pocket-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose -f compose.prod.yml --env-file .env.production exec -T db \
  pg_dump -U pocket -d pocket | gzip > "$file"
find "$OUT" -name 'pocket-*.sql.gz' -mtime +14 -delete
echo "Backup written: $file"
