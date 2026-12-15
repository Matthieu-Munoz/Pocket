#!/usr/bin/env bash
source "$(dirname "$0")/lib.sh"
exec 9>"$state/maintenance.lock"
flock -n 9 || exit 0
mark(){
 db -q -c "insert into admin.jobs(name,completed_at,ok,value) values('$1',now(),$2,$3)
 on conflict(name) do update set completed_at=excluded.completed_at,ok=excluded.ok,value=excluded.value;"
}
db -q -c 'select admin.snapshot()' >/dev/null
free=$(df -B1 --output=avail "$web_dir" | tail -1 | tr -d ' ')
[[ "$free" =~ ^[0-9]+$ ]]
mark disk true "$free"
backup=$(find "${POCKET_BACKUP_DIR:-/opt/pocket-backups}" -name 'pocket-*.sql.gz' -size +0 -printf '%T@\n' | sort -rn | head -1)
if [[ -n "$backup" ]]; then
 db -q -c "insert into admin.jobs(name,completed_at,ok) values('backup',to_timestamp($backup),true)
 on conflict(name) do update set completed_at=excluded.completed_at,ok=true"
fi
if [[ "${1:-}" = --purge ]]; then
 mkdir -p "$state/journal"
 # Reuse the migrator's DB settings without persisting another credentials file.
 if web run --rm --no-deps -T --entrypoint node migrate -e 'console.log("DATABASE_URL="+process.env.DATABASE_URL)' | docker run --rm --network "${POCKET_NETWORK:-pocket_default}" --env-file /dev/stdin \
  --user "$(id -u):$(id -g)" -v "$state/journal:/journal" -e POCKET_DELETION_JOURNAL=/journal/deletions \
  pocket-admin-jobs:current; then
    mark purge true NULL
 else
    mark purge false NULL
    exit 1
 fi
fi
