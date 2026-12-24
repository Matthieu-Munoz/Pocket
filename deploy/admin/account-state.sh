#!/usr/bin/env bash
# The account state kept outside the database and its dumps (deploy/README.md,
# section 5): suspensions, deletion requests and their cancellations, removed
# devices, key epochs, the data home. Run on the VPS as the deployment user.
#
#   account-state.sh export          write it (every 15 minutes, before a deploy
#                                    and before the daily purge)
#   account-state.sh export --replace  the same over a file that is lost or
#                                    damaged, or not of this database: only when
#                                    no dump was restored (README, section 5)
#   account-state.sh begin-restore   write it a last time, then hold the exports
#                                    and the purge until `apply`
#   account-state.sh apply           move the restored database forward to it;
#                                    only with a restore open
#   account-state.sh cancel-restore  the restore didn't happen: release them
set -euo pipefail
source "$(dirname "$0")/lib.sh"
command="${1:-}"
case "$command" in
  export | begin-restore | apply | cancel-restore) ;;
  *) sed -n '2,15s/^# \{0,1\}//p' "$0" >&2; exit 2 ;;
esac
[[ -z "${2:-}" || "$*" = "export --replace" ]] || { echo "Unknown option: $2" >&2; exit 2; }
maintenance_lock 300 || { echo "Another maintenance job is still running: nothing done." >&2; exit 1; }

case "$command" in
  export)
    export_account_state ${2:+"$2"}
    ;;
  begin-restore)
    if [[ -e "$restoring" ]]; then
      echo "A restore is already open since $(cat "$restoring"): the account state stays as it was exported then."
      exit 0
    fi
    # The database may be the reason for the restore: then the last export is
    # the newest state there is.
    export_account_state ||
      echo "Not exported now (above): the last export is the one apply will use." >&2
    if [[ ! -s "$account_state" ]]; then
      echo "There is no account state at $account_state: see deploy/README.md, section 5, Without an account state." >&2
      exit 1
    fi
    date -u +%Y-%m-%dT%H:%M:%SZ > "$restoring"
    echo "Restore open. Last export: $(date -r "$account_state" -u +%Y-%m-%dT%H:%M:%SZ)"
    ;;
  apply)
    [[ -e "$restoring" ]] || { echo "No restore is open: nothing applied. begin-restore opens one (deploy/README.md, section 5)." >&2; exit 1; }
    [[ -s "$account_state" ]] || { echo "There is no account state at $account_state: nothing applied." >&2; exit 1; }
    run_job node scripts/account-state.ts apply /journal/account-state.json
    rm -f "$restoring"
    ;;
  cancel-restore)
    [[ -e "$restoring" ]] || { echo "No restore is open."; exit 0; }
    since=$(cat "$restoring")
    rm -f "$restoring"
    # A dump was restored after all: the restore stays open.
    export_account_state || { echo "$since" > "$restoring"; echo "The restore stays open." >&2; exit 1; }
    ;;
esac
