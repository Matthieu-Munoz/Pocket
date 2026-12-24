#!/usr/bin/env bash
source "$(dirname "$0")/lib.sh"
exec 9>"$state/maintenance.lock"
flock -n 9 || exit 0
mark(){
 db -q -c "insert into admin.jobs(name,completed_at,ok,value) values('$1',now(),$2,$3)
 on conflict(name) do update set completed_at=excluded.completed_at,ok=excluded.ok,value=excluded.value;"
}
# The server's own nightly clean-up removes every image no container runs,
# this one included: built again here when it is gone.
image=pocket-admin-jobs:current
runner(){
 docker image inspect "$image" >/dev/null 2>&1 ||
  docker build --quiet --target admin-jobs -t "$image" "$root" >/dev/null
}
db -q -c 'select admin.snapshot()' >/dev/null
free=$(df -B1 --output=avail "$web_dir" | tail -1 | tr -d ' ')
[[ "$free" =~ ^[0-9]+$ ]]
mark disk true "$free"
# Only report an observed, completed dump. A missing or unreadable
# directory removes the current indication, never the history. Still run
# scheduled maintenance before surfacing a failed scan to cron.
scan_status=0
if ! backup=$(find "${POCKET_BACKUP_DIR:-/opt/pocket-backups}" -type f -name 'pocket-*.sql.gz' -size +0 -printf '%T@\n' | sort -rn | sed -n '1p'); then
 backup=
 scan_status=1
fi
if [[ -z "$backup" ]]; then
 db -q -c "delete from admin.jobs where name='backup'"
else
 db -q -c "insert into admin.jobs(name,completed_at,ok) values('backup',to_timestamp($backup),true)
 on conflict(name) do update set completed_at=excluded.completed_at,ok=true"
fi
if [[ "${1:-}" = --purge ]]; then
 mkdir -p "$state/journal"
 # Reuse the migrator's DB settings without persisting another credentials file.
 if runner && web run --rm --no-deps -T --entrypoint node migrate -e 'console.log("DATABASE_URL="+process.env.DATABASE_URL)' | docker run --rm --network "${POCKET_NETWORK:-pocket_default}" --env-file /dev/stdin \
  --user "$(id -u):$(id -g)" -v "$state/journal:/journal" -e POCKET_DELETION_JOURNAL=/journal/deletions \
  "$image"; then
    mark purge true NULL
 else
    mark purge false NULL
    exit 1
 fi
fi
exit "$scan_status"
