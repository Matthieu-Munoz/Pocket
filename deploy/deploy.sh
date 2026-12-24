#!/usr/bin/env bash
# Deploy the current origin/main to the VPS: tag the running images :previous,
# build, export the account state (deploy/admin/account-state.sh), back up the
# database (deploy/backup.sh), then migrate and restart.
# Undo: deploy/README.md, Rollback.
#   POCKET_SSH=pocket-vps ./deploy/deploy.sh
# POCKET_SSH is an SSH host alias from ~/.ssh/config (default: pocket-vps).
set -euo pipefail

HOST="${POCKET_SSH:-pocket-vps}"
DIR="${POCKET_DIR:-/opt/pocket}"
VERSION="$(git rev-parse --short HEAD)"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree is dirty; commit first." >&2
  exit 1
fi
if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main 2>/dev/null)" ]]; then
  echo "HEAD is not origin/main; push first (the VPS pulls from GitHub)." >&2
  exit 1
fi

echo "Deploying $VERSION to $HOST:$DIR"
ssh "$HOST" bash -s -- "$DIR" "$VERSION" <<'REMOTE'
set -euo pipefail
# This script is bash's stdin (ssh ... bash -s): any command below that reads
# stdin would swallow the rest of it, and the deploy would stop silently with
# exit 0. Every docker and script call gets </dev/null.
cd "$1"
export APP_VERSION="$2"
compose() { docker compose -f compose.prod.yml --env-file .env.production "$@"; }
git fetch --quiet origin main
git checkout --quiet --detach "$2"

# --- steps (deploy/README.md § 4) ---
# 1. Keep the images that run now as :previous, so a bad deploy can be undone
#    by retagging them (deploy/README.md, Rollback). Tag what the container
#    was started from, not :latest, which a failed deploy may have rebuilt.
#    A web container that isn't healthy is not worth going back to: the
#    :previous from the last good deploy stays. The one-shot migrate
#    container may be gone: then its :latest, if any. A first deploy has
#    neither.
for service in web migrate; do
  container="$(compose ps -a -q "$service")"
  if [[ -n "$container" ]]; then
    if [[ "$service" == web ]]; then
      state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container")"
      if [[ "$state" != healthy ]]; then
        echo "The running web container is $state, not healthy: keeping the existing pocket-web:previous."
        continue
      fi
    fi
    image="$(docker inspect --format '{{.Image}}' "$container")"
  elif docker image inspect "pocket-$service:latest" >/dev/null 2>&1; then
    image="pocket-$service:latest"
  else
    echo "No pocket-$service image to keep."
    continue
  fi
  docker tag "$image" "pocket-$service:previous"
  echo "Tagged the running pocket-$service image as pocket-$service:previous"
done

# 2. Build the new images while the old ones still serve.
compose build </dev/null
docker build --quiet --target admin-jobs -t pocket-admin-jobs:current . </dev/null >/dev/null

# 3. Back up before the migrate container runs. Only a first deploy (no
#    database volume yet) has nothing to dump. Otherwise the database is
#    started if it is stopped, and the deploy stops if it won't start or the
#    backup fails: the migration never runs without a fresh dump. The
#    account state is exported first: it is what a rollback to that dump
#    applies. It refuses while a restore is open.
project="$(compose config | sed -n 's/^name: //p' | head -1)"
if [[ -z "$project" ]]; then
  echo "Could not read the compose project name: deploy stopped before migrating." >&2
  exit 1
fi
if ! docker volume inspect "${project}_db-data" >/dev/null 2>&1; then
  echo "No ${project}_db-data volume: first deploy, nothing to back up."
else
  compose up -d --wait db </dev/null ||
    { echo "The database did not start: deploy stopped before migrating." >&2; exit 1; }
  POCKET_DIR="$1" deploy/admin/account-state.sh export </dev/null ||
    { echo "The account state was not exported: deploy stopped before migrating." >&2; exit 1; }
  POCKET_DIR="$1" deploy/backup.sh </dev/null ||
    { echo "The backup failed: deploy stopped before migrating." >&2; exit 1; }
fi
# --- end of steps ---

# 4. Migrate, then swap the web container.
compose up -d --no-build --wait --remove-orphans </dev/null
# After a rollback the file holds key verifiers the migration just made the
# columns for again: this export puts them back. The next one, within 15
# minutes, does it if this one can't.
POCKET_DIR="$1" deploy/admin/account-state.sh export </dev/null ||
  echo "The account state was not exported after the migration: run it again (deploy/README.md, section 5)." >&2

# 5. Publish the build hash (local-first design §10): the SHA-256 of every
#    static file the new container serves, read inside it, beside the APK,
#    served at /api/build-hash.txt. The new web already serves: a failure
#    here removes the old list (never a wrong one) and the check below fails.
rm -f downloads/build-hash.txt
if compose exec -T web sh -s -- /app/apps/web "$2" <deploy/build-hash.sh >downloads/build-hash.txt.new; then
  mv downloads/build-hash.txt.new downloads/build-hash.txt
else
  rm -f downloads/build-hash.txt.new
  echo "The build hash could not be read from the web container." >&2
fi
docker image prune -f >/dev/null
compose ps
REMOTE

echo "Checking https://pocket-app.fr/api/health"
health="$(curl -fsS https://pocket-app.fr/api/health)"
echo "$health"
# A deploy that stopped early on the VPS still exits 0 over ssh if its last
# command did: only the version production reports proves the swap happened.
if [[ "$health" != *"\"version\":\"$VERSION\""* ]]; then
  echo "Production does not report $VERSION: the deploy did not complete." >&2
  exit 1
fi
# Read whole, then its first line: `| head -1` closed the pipe on curl, whose
# error 23 stopped the script here after a good deploy.
hashes="$(curl -fsS https://pocket-app.fr/api/build-hash.txt)"
if [[ "$hashes" != "# Pocket $VERSION:"* ]]; then
  echo "/api/build-hash.txt doesn't list $VERSION: the build hash wasn't published." >&2
  exit 1
fi
echo "Build hash published: https://pocket-app.fr/api/build-hash.txt"
