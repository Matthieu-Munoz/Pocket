#!/usr/bin/env bash
# Deploy the current origin/main to the VPS.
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
APP_VERSION="$2" docker compose -f compose.prod.yml --env-file .env.production \
  up -d --build --wait --remove-orphans
docker image prune -f >/dev/null
docker compose -f compose.prod.yml --env-file .env.production ps
REMOTE

echo "Checking https://pocket.matthieu-mnz.fr/api/health"
curl -fsS https://pocket.matthieu-mnz.fr/api/health && echo
