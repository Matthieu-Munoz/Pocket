#!/usr/bin/env bash
# Exercise the maintenance script without a real directory, deployment or database.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$(dirname "$0")/jobs.sh" "$tmp/jobs.sh"
cat > "$tmp/lib.sh" <<'STUBS'
set -euo pipefail
state=$(dirname "$0")
web_dir="$state"
flock(){ :; }
df(){ echo 9000; }
find(){
 case "$mode" in
  unreadable) echo 1711111111; return 1 ;;
  empty) return 0 ;;
  valid) printf '1711111111.0\n1722222222.0\n1711111100.0\n' ;;
  directory) [[ " $* " == *' -type f '* ]] || echo 1733333333 ;;
  *) exit 99 ;;
 esac
}
db(){ echo "$*" >>"$state/statements"; }
web(){ echo fake; }
docker(){ cat >/dev/null; echo purge-invoked >>"$state/statements"; }
STUBS
for mode in valid empty directory unreadable; do
 : >"$tmp/statements"
 code=0
 mode="$mode" bash "$tmp/jobs.sh" --purge || code=$?
 if [[ "$mode" = valid ]]; then
  grep -q 'to_timestamp(1722222222.0),true' "$tmp/statements"
 else
  grep -qi "delete from admin.jobs where name='backup'" "$tmp/statements"
  ! grep -q 'to_timestamp' "$tmp/statements" || exit 1
 fi
 grep -q '^purge-invoked$' "$tmp/statements"
 grep -q "'purge',now(),true" "$tmp/statements"
 if [[ "$mode" = unreadable ]]; then [[ "$code" = 1 ]]; else [[ "$code" = 0 ]]; fi
 echo "PASS $mode"
done
