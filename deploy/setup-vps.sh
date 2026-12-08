#!/usr/bin/env bash
# Pocket app setup on the VPS, run as the unprivileged `pocket-deploy` user
# (no sudo). The root-only steps (user creation, Docker, /opt dirs) and the
# Cloudflare Tunnel route are done once by hand: see deploy/README.md. Idempotent.
#   ssh pocket-vps 'bash -s' < deploy/setup-vps.sh
set -euo pipefail

DIR=/opt/pocket
BACKUPS=/opt/pocket-backups
REPO=https://github.com/Matthieu-Munoz/Pocket.git

docker info >/dev/null 2>&1 || { echo "No Docker access: is $USER in the docker group?" >&2; exit 1; }
[[ -w "$DIR" && -w "$BACKUPS" ]] || { echo "$DIR and $BACKUPS must exist and be owned by $USER" >&2; exit 1; }

# 1. Code
[[ -d "$DIR/.git" ]] || git clone "$REPO" "$DIR"

# 1b. Android APK served at /pocket.apk (deploy/publish-apk.sh). Created here,
# owned by us: if Docker created the bind-mount source it would belong to root.
mkdir -p "$DIR/downloads"

# 2. Production secrets (generated once, never committed)
if [[ ! -f "$DIR/.env.production" ]]; then
  umask 077
  cat > "$DIR/.env.production" <<ENV
POSTGRES_PASSWORD=$(openssl rand -hex 32)
WEB_PORT=3500
ENV
  echo "Created $DIR/.env.production"
fi

# 3. Daily database backup at 03:15 (user crontab, 14 days kept)
line="15 3 * * * $DIR/deploy/backup.sh >> $BACKUPS/backup.log 2>&1"
{ crontab -l 2>/dev/null | grep -v 'deploy/backup.sh' || true; echo "$line"; } | crontab -

echo "VPS ready for Pocket. Deploy with ./deploy/deploy.sh from your machine."
