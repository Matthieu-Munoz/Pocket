#!/usr/bin/env bash
source "$(dirname "$0")/lib.sh"
if ! maintenance_lock 60; then
 # The purge is the step after a restore, and the privacy page's promise: a
 # run that did nothing says so. The snapshot alone comes round again.
 [[ "${1:-}" = --purge ]] || exit 0
 echo "Another maintenance job is still running: nothing was purged. Run it again." >&2
 exit 1
fi
# A restore's second copy holds everyone's rows: said each day until it goes.
leftover=$(db -Atc "select string_agg(datname, ', ') from pg_database where datname in ('pocket_before_restore','pocket_restored')")
# `apply` wrote the file last: the number of the database it moved forward.
applied=
if grep -q '"applied":true' "$account_state" 2>/dev/null; then
 applied=$(sed -n 's#.*"source":"[0-9]*/\([0-9]*\)/.*#\1#p' "$account_state")
fi
waiting=
[[ -z "$applied" ]] || waiting=$(db -Atc "select datname from pg_database where datname='pocket_restored' and oid::text='$applied'")
if [[ -n "$waiting" ]]; then
 echo "$waiting is ready and waiting to take the live database's name: swap the names (deploy/README.md, section 5), don't drop it."
elif [[ -n "$leftover" ]]; then
 echo "Still there from a restore: $leftover. Drop it once the app is checked (deploy/README.md, section 5)."
fi
mark(){
 db -q -c "insert into admin.jobs(name,completed_at,ok,value) values('$1',now(),$2,$3)
 on conflict(name) do update set completed_at=excluded.completed_at,ok=excluded.ok,value=excluded.value;"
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
 # The account state first: with a restore open, or a database older than the
 # file, the purge would act on requests that may since have been cancelled.
 if export_account_state && run_job; then
    mark purge true NULL
 else
    mark purge false NULL
    exit 1
 fi
fi
exit "$scan_status"
