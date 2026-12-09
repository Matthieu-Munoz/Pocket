#!/usr/bin/env bash
# Deploy the current origin/main to the VPS: tag the running images :previous,
# build, back up the database (deploy/backup.sh), then migrate and restart.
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
cd "$1"
git fetch --quiet origin main
git checkout --quiet --detach "$2"

# 1. Keep the images that run now as :previous, so a bad deploy can be undone
#    by retagging them (deploy/README.md, Rollback). Tag what the containers
#    were started from, not :latest, which a failed deploy may have rebuilt.
#    A first deploy has none.
for service in web migrate; do
  container="$(docker compose -f compose.prod.yml --env-file .env.production ps -a -q "$service")"
  if [[ -n "$container" ]]; then
    docker tag "$(docker inspect --format '{{.Image}}' "$container")" "pocket-$service:previous"
    echo "Tagged the running pocket-$service image as pocket-$service:previous"
  fi
done

# 2. Build the new images while the old ones still serve.
APP_VERSION="$2" docker compose -f compose.prod.yml --env-file .env.production build

# 3. Back up before the migrate container runs. A failed backup stops the
#    deploy: nothing has changed yet. A first deploy has no database to dump.
if [[ -n "$(docker compose -f compose.prod.yml --env-file .env.production ps --status running -q db)" ]]; then
  deploy/backup.sh
else
  echo "No running database yet: nothing to back up."
fi

# 4. Migrate, then swap the web container.
APP_VERSION="$2" docker compose -f compose.prod.yml --env-file .env.production \
  up -d --no-build --wait --remove-orphans
docker image prune -f >/dev/null
docker compose -f compose.prod.yml --env-file .env.production ps
REMOTE

echo "Checking https://pocket.matthieu-mnz.fr/api/health"
curl -fsS https://pocket.matthieu-mnz.fr/api/health && echo
