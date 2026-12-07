#!/usr/bin/env bash
# One-time VPS setup for Pocket (Ubuntu + CloudPanel). Idempotent.
# Run on the VPS as a sudo-capable user:
#   curl -fsSL https://raw.githubusercontent.com/Matthieu-Munoz/Pocket/main/deploy/setup-vps.sh | bash
# or copy it over and run `bash setup-vps.sh`.
set -euo pipefail

DIR=/opt/pocket
REPO=https://github.com/Matthieu-Munoz/Pocket.git
DOMAIN=pocket.matthieu-mnz.fr

# 1. Docker Engine + compose plugin (official repo)
if ! command -v docker >/dev/null; then
  echo "Installing Docker…"
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER" || true

# 2. Code
if [[ ! -d "$DIR/.git" ]]; then
  sudo mkdir -p "$DIR"
  sudo chown "$USER":"$USER" "$DIR"
  git clone "$REPO" "$DIR"
fi

# 3. Production secrets (generated once, never committed)
if [[ ! -f "$DIR/.env.production" ]]; then
  cat > "$DIR/.env.production" <<ENV
POSTGRES_PASSWORD=$(openssl rand -hex 32)
WEB_PORT=3100
ENV
  chmod 600 "$DIR/.env.production"
  echo "Created $DIR/.env.production"
fi

# 4. Daily database backup at 03:15, 14 days kept
sudo tee /etc/cron.d/pocket-backup >/dev/null <<CRON
15 3 * * * $USER $DIR/deploy/backup.sh >> /var/log/pocket-backup.log 2>&1
CRON

cat <<NEXT

VPS ready. Remaining steps:
  1. CloudPanel reverse proxy (as root):
       clpctl site:add:reverse-proxy --domainName=$DOMAIN \\
         --reverseProxyUrl=http://127.0.0.1:3100 \\
         --siteUser=pocket --siteUserPassword='<strong password>'
       clpctl lets-encrypt:install:certificate --domainName=$DOMAIN
  2. Log out and back in (docker group), then from your machine:
       ./deploy/deploy.sh
NEXT
