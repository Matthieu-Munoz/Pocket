# Deploying Pocket

Target: Ubuntu VPS `51.77.145.211` running CloudPanel, domain `pocket.matthieu-mnz.fr` on Cloudflare.

## 1. Deploy user and SSH access (once)

The VPS is shared with other projects, so Pocket runs under a dedicated
unprivileged user, `pocket-deploy`: no sudo, owns `/opt/pocket` and
`/opt/pocket-backups`, and can use Docker. Note that Docker access is close
to root access on that host; it is the minimum needed to run the stack.

On your Mac:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/pocket_vps -C "pocket-deploy" -N ""
cat ~/.ssh/pocket_vps.pub
```

```
# ~/.ssh/config
Host pocket-vps
    HostName 51.77.145.211
    User pocket-deploy
    IdentityFile ~/.ssh/pocket_vps
    IdentitiesOnly yes
```

On the VPS, as a sudo user (paste the public key where shown):

```bash
command -v docker || curl -fsSL https://get.docker.com | sudo sh
sudo adduser --disabled-password --gecos "Pocket deploy" pocket-deploy
sudo usermod -aG docker pocket-deploy
sudo install -d -m 700 -o pocket-deploy -g pocket-deploy /home/pocket-deploy/.ssh
echo 'PASTE_PUBLIC_KEY_HERE' | sudo tee /home/pocket-deploy/.ssh/authorized_keys >/dev/null
sudo chown pocket-deploy:pocket-deploy /home/pocket-deploy/.ssh/authorized_keys
sudo chmod 600 /home/pocket-deploy/.ssh/authorized_keys
sudo install -d -o pocket-deploy -g pocket-deploy /opt/pocket /opt/pocket-backups
```

If `sudo sshd -T | grep -Ei '^(allowusers|allowgroups)'` prints a list, add
`pocket-deploy` to it in `/etc/ssh/sshd_config` and `sudo systemctl reload ssh`.

## 2. App setup (once)

```bash
ssh pocket-vps 'bash -s' < deploy/setup-vps.sh
```

Clones the repo to `/opt/pocket`, generates `/opt/pocket/.env.production`
(random Postgres password) and installs a daily `pg_dump` cron job for
`pocket-deploy` (`/opt/pocket-backups`, 14 days).

## 3. DNS (Cloudflare)

`A  pocket  51.77.145.211`. Create it **DNS only** (grey cloud) first so Let's Encrypt can validate, then switch it to **Proxied**. SSL/TLS mode for the zone: **Full (strict)**.

## 4. CloudPanel reverse proxy

UI: _Add Site → Create a Reverse Proxy_, domain `pocket.matthieu-mnz.fr`, reverse proxy URL `http://127.0.0.1:3500`. Then _SSL/TLS → Actions → New Let's Encrypt Certificate_.

Or as root on the VPS (CloudPanel needs root, so this stays a manual step):

```bash
clpctl site:add:reverse-proxy --domainName=pocket.matthieu-mnz.fr \
  --reverseProxyUrl=http://127.0.0.1:3500 \
  --siteUser=pocket-site --siteUserPassword='<strong password>'
clpctl lets-encrypt:install:certificate --domainName=pocket.matthieu-mnz.fr
```

## 5. Deploy

```bash
git push origin main
./deploy/deploy.sh
```

Backups: `deploy/backup.sh` (run by cron). Restore:

```bash
gunzip -c /opt/pocket-backups/pocket-XXXX.sql.gz | \
  docker compose -f compose.prod.yml --env-file .env.production exec -T db psql -U pocket -d pocket
```
