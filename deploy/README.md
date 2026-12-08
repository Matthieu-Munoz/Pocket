# Deploying Pocket

Target: Ubuntu 24.04 VPS `51.77.145.211` (shared with other apps), domain `pocket.matthieu-mnz.fr` served through a Cloudflare Tunnel.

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

## 2b. No login (for now)

Pocket has no password and no login: anyone who has the URL opens the app
and its API. Google sign-in, with one set of pockets per account, comes
later ([design](../docs/superpowers/specs/2026-12-08-google-accounts-design.md)).

**Existing install:** the deploy that removes login runs migration
`0003_drop_auth`, which drops the `sessions` and `login_attempts` tables. A
`POCKET_PASSWORD_HASH` line left in `/opt/pocket/.env.production` is ignored;
delete it whenever convenient.

## 3. Public hostname (Cloudflare Tunnel)

The VPS publishes its apps through the Cloudflare Tunnel `vps-main`
(cloudflared on the VPS); ports 80/443 and CloudPanel are not in the path,
and Cloudflare terminates HTTPS.

Cloudflare dashboard → Networking → Tunnels → `vps-main` → Routes →
Add route → Published application:

- Hostname: `pocket.matthieu-mnz.fr`
- Service URL: `http://127.0.0.1:3500`

Cloudflare creates the DNS record itself. Port 3100 is taken by another app
on this VPS; keep `WEB_PORT` and the route in sync if it ever changes.

## 4. Deploy

```bash
git push origin main
./deploy/deploy.sh
```

Android APK: `./deploy/publish-apk.sh` builds it and uploads it to
`/opt/pocket/downloads/pocket.apk`, which the web container (read-only mount)
serves at `/pocket.apk`. The folder is created by `setup-vps.sh` and by the
script; it must exist before the web container starts, or Docker creates it
owned by root and uploads fail. Until an APK is published, `/pocket.apk` is a 404.

Backups: `deploy/backup.sh` (run by cron). Restore:

```bash
gunzip -c /opt/pocket-backups/pocket-XXXX.sql.gz | \
  docker compose -f compose.prod.yml --env-file .env.production exec -T db psql -U pocket -d pocket
```
