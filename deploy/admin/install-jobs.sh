#!/usr/bin/env bash
source "$(dirname "$0")/lib.sh"
docker build --target admin-jobs -t pocket-admin-jobs:current "$root"
# Operate from a stable release checkout. Retain all non-admin crontab entries.
existing=$(mktemp "$state/crontab.XXXXXXXX")
trap 'rm -f "$existing" "$existing.err"' EXIT
if ! crontab -l >"$existing" 2>"$existing.err"; then
 grep -qi 'no crontab' "$existing.err" || { cat "$existing.err" >&2; exit 1; }
fi
{
 sed -e '/# pocket-admin-maintenance$/d' -e '/# pocket-account-state$/d' "$existing"
 printf '24 4 * * * "%s/deploy/admin/jobs.sh" --purge >> "%s/jobs.log" 2>&1 # pocket-admin-maintenance\n' "$root" "$state"
 printf '*/15 * * * * "%s/deploy/admin/account-state.sh" export 2>&1 >/dev/null | tail -n 5 >> "%s/account-state.log" # pocket-account-state\n' "$root" "$state"
} | crontab -
"$root/deploy/admin/account-state.sh" export
"$root/deploy/admin/jobs.sh"
