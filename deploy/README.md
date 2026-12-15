# Deploying Pocket

Target: Ubuntu 24.04 VPS `51.77.145.211` (shared with other apps), domain `pocket-app.fr` served through a Cloudflare Tunnel.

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

## 2b. Sign-in and the local store

Pocket signs in with Google (client ids only: no client secret anywhere) and
keeps the budget on each device, end-to-end encrypted. `/opt/pocket/.env.production`
needs the lines of `.env.production.example`: the web and Android client ids,
two random secrets (`openssl rand -base64 32`), the owner's Google address
for the allowlist, the legacy owner and the privacy contact, and
`POCKET_LEGACY_READ_ONLY=1`. Once the admin console holds a sign-up policy
([docs/admin](../docs/admin/README.md)), it decides who may create an account:
the allowlist and `POCKET_MAX_USERS` no longer do, so approve a new address
there. `compose.prod.yml` refuses to start without the
web client id and the two secrets. The web client's _Authorized JavaScript
origins_ (Google Cloud, project `pocket-mnz`) must list the public URL.

A `POCKET_PASSWORD_HASH` line left from before `0003_drop_auth` is ignored;
delete it whenever convenient.

## 3. Public hostname (Cloudflare Tunnel)

The VPS publishes its apps through the Cloudflare Tunnel `vps-main`
(cloudflared on the VPS); ports 80/443 and CloudPanel are not in the path,
and Cloudflare terminates HTTPS.

Cloudflare dashboard → Networking → Tunnels → `vps-main` → Routes →
Add route → Published application:

- Hostname: `pocket-app.fr`
- Service URL: `http://127.0.0.1:3500`

Use a proxied CNAME to the tunnel for the root and a proxied CNAME to
the root for `www`. Redirect `www` to `https://pocket-app.fr` with the path
and query intact. Enable Always Use HTTPS and Full (strict).

Keep `https://pocket.matthieu-mnz.fr` on the same tunnel and in Google's
authorized JavaScript origins. Older Android installs use it for updates,
and browsers store budgets and encryption keys separately per origin.
Keep the old site available for sync and pairing before clearing site data.

Port 3100 is taken by another app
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

The app updates itself from that file (patterns.md § App update (Android)): it
reads the release record served at `/api/app/release`, offers a build whose
version code is higher than its own, downloads `/pocket.apk`, checks its
SHA-256 against the record and hands it to Android's installer. So:

- the script sets the version code to the number of commits on the built
  commit (`POCKET_VERSION_CODE=$(git rev-list --count HEAD)`, read by
  `apps/mobile/app.config.ts`), and refuses any APK, built or given, whose
  version code is lower than the published record's (`POCKET_RELEASE_URL`,
  default `https://pocket-app.fr/api/app/release`; no record yet is
  fine). Publish from `main` only: a side branch can have fewer commits;
- every APK is signed with Pocket's release key (`POCKET_KEYSTORE`, above in
  the script): Android installs an update only over an app signed with the same
  key, so the key never changes.

Each deploy, on the VPS:

1. tags the images it is about to replace `pocket-web:previous` and
   `pocket-migrate:previous` (a web container that isn't healthy is skipped,
   so `:previous` stays the last good one);
2. builds the new images while the old ones still serve;
3. starts the database if it is stopped and runs `deploy/backup.sh`. Only a
   first deploy, with no `pocket_db-data` volume yet, skips the backup;
4. migrates and swaps the web container;
5. publishes the build hash: `deploy/build-hash.sh`, run inside the new web
   container, lists the SHA-256 of every static file it serves by URL path
   into `downloads/build-hash.txt`, served at `/api/build-hash.txt`. Its
   first line names the commit `/api/health` reports. To check the site
   against it from anywhere:

   ```bash
   curl -fsS https://pocket-app.fr/api/build-hash.txt | tail -n +2 |
     while read -r sum url; do
       [ "$(curl -fsS "https://pocket-app.fr$url" | shasum -a 256 | cut -d' ' -f1)" = "$sum" ] || echo "differs: $url"
     done
   ```

If the database won't start or the backup fails, the deploy stops before
step 4: the checkout and the images have changed, the database and the
running app have not. Don't finish such a deploy by hand with `docker compose
... up -d`: that runs the migration with no fresh backup. Fix the backup and
run `deploy.sh` again.

## 5. Backups and restore

`deploy/backup.sh` writes `/opt/pocket-backups/pocket-YYYYMMDD-HHMMSS.sql.gz`
every night at 03:15 (cron) and before each deploy's migration; dumps older
than 14 days are deleted. A dump drops each table before recreating it
(`pg_dump --clean --if-exists`), so it restores over the live database, as
long as nothing the dump doesn't know depends on its tables (after a
migration, see section 6). On the VPS, from `/opt/pocket`:

```bash
ls -t /opt/pocket-backups/                # newest first
docker compose -f compose.prod.yml --env-file .env.production stop web
gunzip -c /opt/pocket-backups/pocket-XXXX.sql.gz | \
  docker compose -f compose.prod.yml --env-file .env.production exec -T db \
  psql -U pocket -d pocket -v ON_ERROR_STOP=1 --single-transaction
docker compose -f compose.prod.yml --env-file .env.production start web
```

`--single-transaction` makes the restore all or nothing. Stopping `web`
first keeps writes out while it runs. Before `start web`, run
`deploy/admin/jobs.sh --purge` from the admin release folder
([operations](../docs/admin/07-operations.md#restore)): accounts purged since
the dump are deleted again, as the privacy page says.

**Two restores need one more step** since migration 0012 (the admin console,
15 December 2026). Both were tried on a throwaway Postgres 18.

- **On a new server, or an empty cluster:** the dump grants rights to the role
  `pocket_admin`, which a dump doesn't hold, and stops on `role "pocket_admin"
  does not exist`. Create it first, then give it back its password (the one in
  `ADMIN_DATABASE_URL`, `~/.pocket-admin/.env.admin`) once the restore is done:

  ```bash
  docker compose -f compose.prod.yml --env-file .env.production exec -T db \
    psql -U pocket -d pocket -v ON_ERROR_STOP=1 -c 'CREATE ROLE pocket_admin'
  # after the restore, in an interactive psql: \password pocket_admin
  # then: ALTER ROLE pocket_admin LOGIN NOINHERIT;
  ```

- **A dump from before 0012, over the live database:** it doesn't know the
  `admin` schema, whose tables depend on `users`. Drop it in the same
  transaction. The console's sign-up policy, suspensions and passkeys go with
  it: provision the console again before opening sign-up.

  ```bash
  { echo 'DROP SCHEMA IF EXISTS admin CASCADE;'
    gunzip -c /opt/pocket-backups/pocket-XXXX.sql.gz; } | \
    docker compose -f compose.prod.yml --env-file .env.production exec -T db \
    psql -U pocket -d pocket -v ON_ERROR_STOP=1 --single-transaction
  ```

**Dumps from before 9 December 2026** (such as
`pocket-20261208-220107.sql.gz`) were taken without `--clean`: restored over
the live database they fail on the first object that exists. Restore them
into an empty database instead: stop `web`, recreate the database, restore,
start `web`. Check a dump with `gunzip -c <dump> | grep -c 'DROP TABLE IF
EXISTS'` (0 means an old one).

```bash
docker compose -f compose.prod.yml --env-file .env.production stop web
docker compose -f compose.prod.yml --env-file .env.production exec -T db \
  psql -U pocket -d postgres -v ON_ERROR_STOP=1 \
  -c 'DROP DATABASE pocket WITH (FORCE)' -c 'CREATE DATABASE pocket'
gunzip -c /opt/pocket-backups/pocket-XXXX.sql.gz | \
  docker compose -f compose.prod.yml --env-file .env.production exec -T db \
  psql -U pocket -d pocket -v ON_ERROR_STOP=1 --single-transaction
docker compose -f compose.prod.yml --env-file .env.production start web
```

## 6. Rollback

A deploy that broke the app is undone on the VPS, from `/opt/pocket`. Set
`C="docker compose -f compose.prod.yml --env-file .env.production"` first.

**The deploy ran no migration** (`packages/db/drizzle/` didn't change between
the two commits): put the web image back.

```bash
# the commit the previous image was built from (its APP_VERSION):
docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' \
  pocket-web:previous | grep APP_VERSION
docker tag pocket-web:previous pocket-web:latest
git checkout --quiet --detach <that commit>       # keeps compose.prod.yml in step
$C up -d --no-build --no-deps --wait web          # web only: no migrate step
curl -fsS http://127.0.0.1:3500/api/health        # the old version
```

**The deploy ran a migration** the old code can't use: the database goes back
to the backup the deploy took just before migrating (the newest dump written
before the deploy, section 5). In this order:

1. **Stop web:** `$C stop web`.
2. **Drop what the new migration created.** Read its SQL (the new files in
   `packages/db/drizzle/`) and list the tables, views and types it creates.
   The dump only drops the objects it knows: a new table with a foreign key
   to an old one blocks the dump's `DROP` of that old table, and the restore
   fails. Columns the migration added to old tables need nothing: the dump
   recreates those tables.
3. **Restore**, with the drops in the same transaction, so a failure leaves
   the database as it was:

   ```bash
   { echo 'DROP VIEW IF EXISTS <view> CASCADE;
           DROP TABLE IF EXISTS <new_table> CASCADE;
           DROP TYPE IF EXISTS <new_type> CASCADE;'
     gunzip -c /opt/pocket-backups/pocket-XXXX.sql.gz; } | \
     $C exec -T db psql -U pocket -d pocket -v ON_ERROR_STOP=1 --single-transaction
   ```

   The dump also puts back Drizzle's migration list, so the next deploy runs
   the migration again.
4. **Start the old web:** the three commands of the no-migration case above
   (`docker tag`, `git checkout`, `$C up -d --no-build --no-deps --wait web`),
   then the health check.

`pocket-migrate:previous`, when the deploy found one to keep, is not needed
for either case. Keep `:previous` until the new version has been checked: the
next deploy replaces it (unless the running web is unhealthy).
