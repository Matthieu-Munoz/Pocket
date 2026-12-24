#!/usr/bin/env bash
# Exercise the maintenance script without a real directory, deployment or database.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$(dirname "$0")/jobs.sh" "$(dirname "$0")/account-state.sh" "$tmp/"
# lib.sh's own functions, on the stand-ins below for what is outside it.
{ cat "$(dirname "$0")/lib.sh"; cat <<'STUBS'
flock(){ [[ "${lock:-free}" = free ]]; }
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
db(){
 if [[ "$*" = *oid::text* ]]; then [[ "$*" = *"'42'"* ]] && echo pocket_restored; return 0
 elif [[ "$*" = *pg_database* ]]; then echo "${leftover:-}"; else echo "$*" >>"$state/statements"; fi
}
web(){ echo DATABASE_URL=fake; }
docker(){
 case "$1" in
  image) [[ -e "$state/image" ]] ;;
  build) echo image-built >>"$state/statements"; [[ "$mode" != unbuildable ]] && touch "$state/image" ;;
  run)
   cat >/dev/null
   [[ -e "$state/image" ]] || return 1
   case "$*" in
    *'account-state.ts export'*)
     [[ "${older:-}" ]] && return 1
     [[ "${only_live:-}" && "$(cat "$state/journal/account-state.json")" != live ]] && return 1
     [[ "$*" = *' --replace' ]] && echo replaced >>"$state/statements"
     echo state-exported >>"$state/statements"
     echo '{}' >"$state/journal/account-state.json" ;;
    *'account-state.ts apply'*) echo state-applied >>"$state/statements" ;;
    *) echo purge-invoked >>"$state/statements" ;;
   esac ;;
  *) exit 99 ;;
 esac
}
STUBS
} > "$tmp/lib.sh"
export ADMIN_STATE_DIR="$tmp" POCKET_DIR="$tmp"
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
 [[ "$(grep -xE 'state-exported|purge-invoked' "$tmp/statements" | paste -sd, -)" = state-exported,purge-invoked ]]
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

runs(){ grep -xE 'state-exported|state-applied|purge-invoked' "$tmp/statements" | paste -sd, - || true; }
touch "$tmp/image"
# Another job holds the lock: the purge says it did nothing, the snapshot waits
# for its next turn.
: >"$tmp/statements"
code=0
out=$(lock=held mode=valid bash "$tmp/jobs.sh" --purge 2>&1) || code=$?
[[ "$code" = 1 && "$out" == *"nothing was purged"* && ! -s "$tmp/statements" ]]
lock=held mode=valid bash "$tmp/jobs.sh"
[[ ! -s "$tmp/statements" ]]
echo "PASS lock held"

# A restore's second copy is reported, and nothing drops it.
: >"$tmp/statements"
out=$(leftover=pocket_before_restore mode=valid bash "$tmp/jobs.sh")
[[ "$out" == *"pocket_before_restore"* ]]
[[ "$(mode=valid bash "$tmp/jobs.sh")" != *"restore"* ]]
! grep -qi 'drop' "$tmp/statements" || exit 1
echo "PASS leftover reported"
# Between `apply` and the swap it is the one to keep.
mkdir -p "$tmp/journal"
echo '{"source":"7/42/1/2/3","applied":true}' >"$tmp/journal/account-state.json"
out=$(leftover=pocket_restored mode=valid bash "$tmp/jobs.sh")
[[ "$out" == *"swap the names"* && "$out" != *"Drop it"* ]]
echo '{"source":"7/41/1/2/3","applied":true}' >"$tmp/journal/account-state.json"
[[ "$(leftover=pocket_restored mode=valid bash "$tmp/jobs.sh")" == *"Drop it"* ]]
echo "PASS restored database waiting for its name"

# A database older than the account state: no purge.
code=0
older=1 mode=valid bash "$tmp/jobs.sh" --purge || code=$?
[[ "$code" = 1 && -z "$(runs)" ]]
grep -q "'purge',now(),false" "$tmp/statements"
echo "PASS database older than the account state"

# From begin-restore to apply: no export, no purge. Nothing is applied before.
state(){ mode=valid bash "$tmp/account-state.sh" "$@"; }
: >"$tmp/statements"
! state apply 2>/dev/null || exit 1
[[ -z "$(runs)" ]]
echo "PASS nothing applied with no restore open"
: >"$tmp/statements"
state begin-restore >/dev/null
[[ "$(runs)" = state-exported ]]
state begin-restore >/dev/null
! state export 2>/dev/null || exit 1
! mode=valid bash "$tmp/jobs.sh" --purge 2>/dev/null || exit 1
[[ "$(runs)" = state-exported ]]
state apply
mode=valid bash "$tmp/jobs.sh" --purge
[[ "$(runs)" = state-exported,state-applied,state-exported,purge-invoked ]]
! state apply 2>/dev/null || exit 1
echo "PASS restore open"

# A dump was restored after all: giving the restore up leaves it open.
state begin-restore >/dev/null
! older=1 state cancel-restore 2>/dev/null || exit 1
[[ -e "$tmp/journal/restoring" ]]
state cancel-restore
[[ ! -e "$tmp/journal/restoring" && ! -e "$tmp/journal/account-state.json.live" ]]
# After `apply` the live file goes back, whatever older files are there.
state begin-restore >/dev/null
echo live >"$tmp/journal/account-state.json.live"
echo applied >"$tmp/journal/account-state.json"
only_live=1 state cancel-restore >/dev/null
[[ ! -e "$tmp/journal/account-state.json.live" && ! -e "$tmp/journal/account-state.json.given-up" ]]
# It isn't this database's: the file stays as it was.
state begin-restore >/dev/null
echo live >"$tmp/journal/account-state.json.live"
echo applied >"$tmp/journal/account-state.json"
! older=1 state cancel-restore 2>/dev/null || exit 1
[[ "$(cat "$tmp/journal/account-state.json")" = applied && -e "$tmp/journal/restoring" ]]
state cancel-restore >/dev/null
echo "PASS cancel-restore"

# Only an export takes --replace, and passes it on.
: >"$tmp/statements"
state export --replace
grep -q '^replaced$' "$tmp/statements"
! state apply --replace 2>/dev/null || exit 1
echo "PASS replace"

# The live database can't be read: the last export serves.
older=1 state begin-restore >/dev/null 2>&1
state cancel-restore
state export
# No account state at all: nothing opens, nothing is applied.
rm "$tmp/journal/account-state.json"
! older=1 state begin-restore >/dev/null 2>&1 || exit 1
[[ ! -e "$tmp/journal/restoring" ]]
! state apply 2>/dev/null || exit 1
code=0
state nothing 2>/dev/null || code=$?
[[ "$code" = 2 ]]
echo "PASS account state missing or unreadable database"
