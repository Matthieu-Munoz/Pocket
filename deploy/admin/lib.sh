#!/usr/bin/env bash
# Run as the deployment user. Never print the production environment.
set -euo pipefail
umask 077
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
web_dir=${POCKET_DIR:-/opt/pocket}
state=${ADMIN_STATE_DIR:-"$HOME/.pocket-admin"}
mkdir -p "$state"
chmod 700 "$state"
export ADMIN_ENV_FILE="${ADMIN_ENV_FILE:-$state/.env.admin}"
web() { docker compose --env-file "$web_dir/.env.production" -f "$web_dir/compose.prod.yml" "$@"; }
db() { web exec -T db psql -X -v ON_ERROR_STOP=1 -U pocket -d pocket "$@"; }
# What outlives a restore (README § 5): the purged accounts and the account state.
journal="$state/journal"
account_state="$journal/account-state.json"
# The live database's own file, kept from `begin-restore` until it is exported
# again under the live name: what giving a restore up goes back to.
live_state="$account_state.live"
# Present from `account-state.sh begin-restore` until `apply`: nothing is
# exported or purged meanwhile. In the folder the purge itself reads.
restoring="$journal/restoring"
# One maintenance script at a time. Waits up to $1 seconds.
maintenance_lock() {
  exec 9>"$state/maintenance.lock"
  flock -w "$1" 9
}
# The server's own nightly clean-up removes every image no container runs,
# this one included: built again here when it is gone.
jobs_image=pocket-admin-jobs:current
jobs_image_ready() {
  docker image inspect "$jobs_image" >/dev/null 2>&1 ||
    docker build --quiet --target admin-jobs -t "$jobs_image" "$root" >/dev/null
}
# POCKET_DB names another database than the live one: `apply` moves the restored
# one forward before it takes the live one's name (README, section 5).
# Runs the jobs image ($@: its command, else the purge) on the migration
# network. The database settings come from the migrator's configuration,
# through a pipe: no other file holds them.
run_job() {
  mkdir -p "$journal"
  jobs_image_ready || return
  web --progress quiet run --rm --no-deps -T --entrypoint node migrate -e '
    for (const name of ["DATABASE_URL", "POCKET_LEGACY_OWNER"])
      if (process.env[name]) console.log(name + "=" + process.env[name]);' </dev/null |
    docker run --rm -i --network "${POCKET_NETWORK:-pocket_default}" --env-file /dev/stdin \
      --user "$(id -u):$(id -g)" --read-only --cap-drop ALL --security-opt no-new-privileges \
      -v "$journal:/journal" -e POCKET_DELETION_JOURNAL=/journal/deletions \
      "$jobs_image" "$@"
}
# Extra arguments go to the export (`--replace`).
export_account_state() {
  if [[ -e "$restoring" ]]; then
    echo "A restore is open since $(cat "$restoring"): the account state is not exported. Run account-state.sh apply (deploy/README.md, section 5)." >&2
    return 1
  fi
  run_job node scripts/account-state.ts export /journal/account-state.json "$@"
}
# The live database's export with a restore given up or begun again: `apply` may
# have moved the file on to the restored database. The kept copy goes back only
# if the live database is the one it was written from.
export_live_state() {
  local said
  if said=$(export_account_state 2>&1); then echo "$said"; return 0; fi
  if [[ -s "$live_state" ]]; then
    [[ ! -e "$account_state" ]] || cp -p "$account_state" "$account_state.given-up"
    cp -p "$live_state" "$account_state"
    if export_account_state; then
      rm -f "$account_state.given-up"
      return 0
    fi
    [[ ! -e "$account_state.given-up" ]] || mv "$account_state.given-up" "$account_state"
  fi
  echo "$said" >&2
  return 1
}
dashboard() { docker compose --env-file "$ADMIN_ENV_FILE" -f "$root/compose.admin.yml" "$@"; }
