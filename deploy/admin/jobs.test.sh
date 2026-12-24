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
  valid|unbuildable) printf '1711111111.0\n1722222222.0\n1711111100.0\n' ;;
  directory) [[ " $* " == *' -type f '* ]] || echo 1733333333 ;;
  *) exit 99 ;;
 esac
}
db(){ echo "$*" >>"$state/statements"; }
web(){ echo fake; }
root="$state"
docker(){
 case "$1" in
  image) [[ -e "$state/image" ]] ;;
  build) echo image-built >>"$state/statements"; [[ "$mode" != unbuildable ]] && touch "$state/image" ;;
  run) cat >/dev/null; [[ -e "$state/image" ]] && echo purge-invoked >>"$state/statements" ;;
  *) exit 99 ;;
 esac
}
STUBS
touch "$tmp/image"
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
 ! grep -q '^image-built$' "$tmp/statements" || exit 1
 echo "PASS $mode"
done
# Its image cleaned away: built again, then the purge runs.
rm "$tmp/image"
: >"$tmp/statements"
mode=valid bash "$tmp/jobs.sh" --purge
[[ "$(grep -xE 'image-built|purge-invoked' "$tmp/statements" | paste -sd, -)" = image-built,purge-invoked ]]
echo "PASS missing image"
# It can't be built: the purge is marked as failed, never as done.
rm "$tmp/image"
: >"$tmp/statements"
code=0
mode=unbuildable bash "$tmp/jobs.sh" --purge || code=$?
[[ "$code" = 1 ]]
grep -q "'purge',now(),false" "$tmp/statements"
! grep -q '^purge-invoked$' "$tmp/statements" || exit 1
echo "PASS image that can't be built"
