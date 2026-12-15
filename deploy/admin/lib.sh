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
dashboard() { docker compose --env-file "$ADMIN_ENV_FILE" -f "$root/compose.admin.yml" "$@"; }
