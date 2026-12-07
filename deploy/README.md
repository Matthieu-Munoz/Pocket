# Deploying Pocket

Target: Ubuntu VPS `51.77.145.211` running CloudPanel, domain `pocket.matthieu-mnz.fr` on Cloudflare.

## 1. SSH access

Add a host alias on your machine (`~/.ssh/config`) so scripts can use `pocket-vps`:

```
Host pocket-vps
    HostName 51.77.145.211
    User <your user>
    IdentityFile ~/.ssh/<your key>
    IdentitiesOnly yes
```

## 2. Server setup (once)

```bash
ssh pocket-vps 'bash -s' < deploy/setup-vps.sh
```

Installs Docker if missing, clones the repo to `/opt/pocket`, generates `/opt/pocket/.env.production` (random Postgres password) and installs a daily `pg_dump` cron job (`/opt/pocket-backups`, 14 days).

## 3. DNS (Cloudflare)

`A  pocket  51.77.145.211`. Create it **DNS only** (grey cloud) first so Let's Encrypt can validate, then switch it to **Proxied**. SSL/TLS mode for the zone: **Full (strict)**.

## 4. CloudPanel reverse proxy

UI: _Add Site → Create a Reverse Proxy_, domain `pocket.matthieu-mnz.fr`, reverse proxy URL `http://127.0.0.1:3100`. Then _SSL/TLS → Actions → New Let's Encrypt Certificate_.

Or as root on the VPS:

```bash
clpctl site:add:reverse-proxy --domainName=pocket.matthieu-mnz.fr \
  --reverseProxyUrl=http://127.0.0.1:3100 \
  --siteUser=pocket --siteUserPassword='<strong password>'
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
