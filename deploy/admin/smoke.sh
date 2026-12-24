#!/usr/bin/env bash
# Run only against fresh local containers. Never use the deployed environment.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
export POCKET_DIR="$work" ADMIN_STATE_DIR="$work/state" ADMIN_ENV_FILE="$work/state/.env.admin"
export ADMIN_OWNER_EMAIL=owner@example.org CF_ACCESS_AUD
CF_ACCESS_AUD=$(openssl rand -hex 32)
project="pocket-admin-test-$$"
network="${project}_default"
export COMPOSE_PROJECT_NAME="$project"
stack() { docker compose -p "$project" -f "$work/compose.prod.yml" "$@"; }
cleanup() {
  docker rm -f "$project-ui" >/dev/null 2>&1 || true
  stack down --volumes >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
touch "$work/.env.production"
cat > "$work/compose.prod.yml" <<YAML
name: $project
services:
  db:
    image: postgres:18-alpine@sha256:160c9d77c84f677c94b26bd4756374f9e5a482a2d225b727776e4d8ad864bf58
    environment:
      POSTGRES_USER: pocket
      POSTGRES_PASSWORD: local
      POSTGRES_DB: pocket
    tmpfs: [/var/lib/postgresql]
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "pocket"]
      interval: 1s
      retries: 45
  migrate:
    image: pocket-migrate:verify
    environment:
      DATABASE_URL: postgres://pocket:local@db:5432/pocket
  web:
    image: pocket-web:verify
    environment:
      DATABASE_URL: postgres://pocket:local@db:5432/pocket
      POCKET_SIGNUP_ALLOWLIST: "One@example.org, two@example.org"
      POCKET_MAX_USERS: "23"
YAML
stack up -d --wait db
stack run --rm -T migrate
stack up -d web
psql_test() { stack exec -T db psql -X -v ON_ERROR_STOP=1 -At -U pocket -d pocket "$@"; }
deploy/admin/provision.sh
[[ $(psql_test -c "select mode || capacity::text from admin.policy") == invite23 ]]
[[ $(psql_test -c 'select count(*) from admin.approvals') == 2 ]]
psql_test -c "delete from admin.approvals where email='one@example.org'"
deploy/admin/provision.sh
[[ $(psql_test -c 'select count(*) from admin.approvals') == 1 ]]
docker run -d --name "$project-ui" --read-only --tmpfs /tmp --cap-drop=ALL \
 --security-opt=no-new-privileges --network "$network" --env-file "$ADMIN_ENV_FILE" \
 -p 127.0.0.1::3000 pocket-admin:verify >/dev/null
address=$(docker port "$project-ui" 3000/tcp)
for _ in {1..60}; do
  if curl -s "http://$address/api/admin/auth/state" >/dev/null; then break; fi
  sleep 0.5
done
for route in auth/state users overview system; do
  test "$(curl -s -w '%{http_code}' -o /dev/null -H 'Host: admin.pocket-app.fr' "http://$address/api/admin/$route")" = 403
done
docker rm -f "$project-ui" >/dev/null
stack exec -T web node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1))"
stack stop web
mkdir "$work/journal"
# The purge needs the account state beside its journal.
for job in "scripts/account-state.ts export /journal/account-state.json" scripts/purge-accounts.ts; do
  # shellcheck disable=SC2086
  stack run --rm --no-deps -T --entrypoint node migrate -e 'console.log("DATABASE_URL="+process.env.DATABASE_URL)' | \
   docker run --rm -i --network "$network" --env-file /dev/stdin --user "$(id -u):$(id -g)" \
   -v "$work/journal:/journal" -e POCKET_DELETION_JOURNAL=/journal/deletions pocket-admin-jobs:verify node $job
done
test -f "$work/journal/deletions"
echo "Verified seed, repeat provisioning, access denial, consumer isolation and offline maintenance."
