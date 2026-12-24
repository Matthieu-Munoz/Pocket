# Deploying Pocket

Target: Ubuntu 24.04 VPS (shared with other apps), domain `pocket-app.fr` served through a Cloudflare Tunnel.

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
    HostName <VPS IP>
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
for the allowlist, the legacy owner and the privacy contact. The legacy routes
are closed without any setting; `POCKET_LEGACY_READ_ONLY=0`, which opens them,
never belongs there. Once the admin console holds a sign-up policy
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
3. starts the database if it is stopped, exports the account state
   (`deploy/admin/account-state.sh export`, section 5) and runs
   `deploy/backup.sh`. Only a first deploy, with no `pocket_db-data` volume
   yet, skips both;
4. migrates and swaps the web container, then exports the account state again;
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

If the database won't start, the export or the backup fails, the deploy stops before
step 4: the checkout and the images have changed, the database and the
running app have not. Don't finish such a deploy by hand with `docker compose
... up -d`: that runs the migration with no fresh backup. Fix the backup and
run `deploy.sh` again.

When a deploy changes the maintenance scripts (`deploy/admin/jobs.sh`,
`account-state.sh`, `lib.sh`), run `deploy/admin/install-jobs.sh` of the same
commit's admin release right after it: until then cron runs the older ones, and
the account state is exported only by deploys. The purge refuses by itself when
the database isn't the live one, even when an older `jobs.sh` starts it, as long
as the deploy's `pocket-admin-jobs:current` image is there.

## 5. Backups and restore

Two things are kept, and a restore needs both.

**The dumps.** `deploy/backup.sh` writes
`/opt/pocket-backups/pocket-YYYYMMDD-HHMMSS.sql.gz` every night at 03:15 (cron)
and before each deploy's migration; dumps are deleted after 14 days, and what a
cut-off one left (`.partial`) after one.

**The account state.** A dump also brings back what people have changed since:
a removed device, a suspension, a deletion request or its cancellation, a key
that was replaced, sync turned off. `deploy/admin/account-state.sh export`
keeps the current state of those in
`~/.pocket-admin/journal/account-state.json`, beside the journal of purged
accounts: ids, dates, epochs, modes and key verifiers, no address and no
label. It runs every 15 minutes (cron, `deploy/admin/install-jobs.sh`), before
each deploy's backup and before the daily purge. The first export of an empty
database, before its first migration, writes nothing. The 15-minute run also
deletes the sign-in attempts older than 24 hours, as the privacy page says.

Each export gives the file and the database the same new mark (the database
keeps it in the comment of its `users` table). A restored database has another
mark or other tables: it is neither exported nor purged until `apply` has run,
whether or not `begin-restore` came first. The purge checks this itself, and
refuses when it can't. Moving to another server or upgrading Postgres to a new
major version gives other numbers too: open a restore before it, `apply` after
it, and everyone signs in again. Copy the `journal` folder with the dumps when
the server changes.

### Restore a dump

On the VPS. `A` is the scripts' folder in the admin release in use (`crontab -l`
shows it). Until a release that has `account-state.sh` is installed, a rollback
of the deploy that first brought it included, it is `/opt/pocket/deploy/admin`.

<!-- restore.test.sh: settings -->

```bash
cd /opt/pocket
set -o pipefail
C="docker compose -f compose.prod.yml --env-file .env.production"
A="$HOME/pocket-admin-releases/<release>/src/deploy/admin"
D="$C exec -T db psql -X -q -U pocket -v ON_ERROR_STOP=1"
# Stops or starts the admin console, where there is one.
console() {
  if docker container inspect pocket-admin-admin-1 >/dev/null 2>&1; then
    docker "$1" pocket-admin-admin-1
  else
    echo "No admin console here: nothing to $1."
  fi
}
# Whether this checkout can work on a database beside the live one.
ready() {
  grep -q POCKET_DB compose.prod.yml || {
    echo "compose.prod.yml here has no POCKET_DB: nothing done. Take the admin release's: cp \$A/../../compose.prod.yml ." >&2
    return 1
  }
}
ls -t /opt/pocket-backups/                # newest first
```

The dump goes into a database of its own, `pocket_restored`, beside the live
one, so the disk must hold a second copy: compare
`$D -d pocket -c "SELECT pg_size_pretty(pg_database_size('pocket'))"` with
`df -h /var/lib/docker`. The two swap names in the last step, together. The
commands are one chain: the first that fails stops the rest, and the live
database is as it was.

<!-- restore.test.sh: restore -->

```bash
dump=/opt/pocket-backups/pocket-XXXX.sql.gz

# The compose file is recent enough; the dump is whole; the state as it is now, and no export or purge until
# `apply`; no writes meanwhile (web, the admin console); the dump, all or
# nothing; the migrations it lacks; the account state; the names.
ready &&
  gzip -t "$dump" &&
  $A/account-state.sh begin-restore &&
  $C stop web &&
  console stop &&
  $D -d postgres -c 'CREATE DATABASE pocket_restored' &&
  gunzip -c "$dump" | $D -d pocket_restored --single-transaction >/dev/null &&
  POCKET_DB=pocket_restored $C run --rm -T migrate </dev/null &&
  POCKET_DB=pocket_restored $A/account-state.sh apply &&
  $D -d postgres --single-transaction \
    -c 'ALTER DATABASE pocket RENAME TO pocket_before_restore' \
    -c 'ALTER DATABASE pocket_restored RENAME TO pocket' &&
  echo "Restored: pocket is the dump, pocket_before_restore the database it replaces."
```

**No "Restored" line:** read the error above it. Don't start web on a half-done
restore, and don't go on to the purge.

- `database "pocket" is being accessed by other users`: only the names are left
  to swap. See who is connected, close it (a `psql` left open, a script) or end
  it with `SELECT pg_terminate_backend(<pid>)`, then swap:

  ```bash
  $D -d postgres -c "SELECT pid, application_name, client_addr, state
    FROM pg_stat_activity WHERE datname IN ('pocket', 'pocket_restored')"
  ```

  <!-- restore.test.sh: swap -->

  ```bash
  $D -d postgres --single-transaction \
    -c 'ALTER DATABASE pocket RENAME TO pocket_before_restore' \
    -c 'ALTER DATABASE pocket_restored RENAME TO pocket'
  ```

- `database "pocket_before_restore" already exists`: an earlier restore's copy.
  Drop it only if the app was checked since, then swap as above.
- Anything else: fix the cause, drop the new database
  (`$D -d postgres -c 'DROP DATABASE IF EXISTS pocket_restored'`) and run the
  chain again.

**To give the restore up** before the names are swapped, wherever the chain
stopped and however many times it ran:

<!-- restore.test.sh: give up -->

```bash
$D -d postgres -c 'DROP DATABASE IF EXISTS pocket_restored' &&
  $A/account-state.sh cancel-restore &&
  $C start web &&
  console start
```

`cancel-restore` goes back to the file that `begin-restore` kept of the live
database (`account-state.json.live`) and changes nothing in it: nobody signs in
again.

`apply` prints counts and only moves forward: devices are removed again,
accounts suspended again, deletion requests and cancellations restored, a
replaced key's epoch raised (the rows and envelopes of earlier epochs go), sync
turned off again with its server copy deleted, or on again with every device
sending its budget. Every session ends: each device signs in again. It runs only
with a restore open, and refuses a database that wasn't restored; if it is cut
off, run it again. Read three of the counts:

- `epochsRaised`: the server holds nothing more of those Pockets. A device
  that has the current key sends the budget again when it is opened. Keep the
  dump until it has.
- `homesMissing`: sync is off and the phone that kept the budget was removed or
  isn't in the dump. A phone becomes the home from the app.
- `suspensionsToCheck`: suspended in the dump, lifted since. Lift them again in
  the console if that still holds:
  `SELECT user_id, since FROM admin.suspensions`.

Then **check two things before the purge** (`$C exec db psql -U pocket -d pocket`):

```sql
-- Who the purge will delete: these requests are more than 30 days old.
SELECT id, deletion_requested_at FROM users
  WHERE deletion_requested_at < now() - interval '30 days';
-- The tables from before the local store. They hold a budget in clear: any
-- count but 0 means the dump is from before they were emptied.
SELECT (SELECT count(*) FROM transactions) AS transactions,
       (SELECT count(*) FROM accounts) AS accounts,
       (SELECT count(*) FROM lines) AS lines,
       (SELECT count(*) FROM pots) AS pots,
       (SELECT count(*) FROM month_closes) AS closes,
       (SELECT count(*) FROM check_ins) AS check_ins,
       (SELECT count(*) FROM sync_ops) AS sync_ops;
```

If the old tables hold rows that had been emptied, empty them again (the purge
does it only with the account `POCKET_LEGACY_OWNER` names):

```sql
TRUNCATE accounts, settings, month_start_rules, pots, groups, lines,
  line_overrides, tags, transactions, transaction_tags, pending_transfers,
  carried_entries, month_closes, check_ins, closed_month_edits, sync_ops;
```

Then the purge, web and the console:

<!-- restore.test.sh: purge -->

```bash
$A/jobs.sh --purge &&     # must end with "accounts:purge …"
  $C start web &&
  console start
```

**Check the app** (sign in, open a budget). Only then, and never in the same
paste as the commands above, drop the database that was replaced. It holds
everyone's rows, purged accounts included, so don't leave it: `jobs.sh` writes a
line in `jobs.log` each day while it is there.

<!-- restore.test.sh: drop -->

```bash
$D -d postgres -c 'DROP DATABASE pocket_before_restore'
```

If the dump is from before the last change of `deploy/admin/grants.sql`, run
`provision.sh` of the admin release in use before the console starts
([operations](../docs/admin/07-operations.md)): the functions that the
migrations made have no grants yet.

`jobs.sh --purge` deletes again the accounts purged since the dump, as the
privacy page says. It stops with an error, and purges nothing, while a restore
is open, when the database isn't the one the account state was written from, or
when another maintenance job runs: don't start web before it has passed. Review the admin passkeys afterwards
([operations](../docs/admin/07-operations.md#restore)).

`deploy/admin/restore.test.sh` runs the commands of this section and of section
6, read from this file, on throwaway local containers: with a dump made at each
migration from the first to the last, a rollback to a dump made at 0015, a dump
cut short, one that fails, a connection left open, no account state, and a
restore given up before `apply`, after it and after two tries.

**When the live database can't be read**, or was already restored,
`begin-restore` says so and keeps the last export, at most 15 minutes old.

**When the account state is damaged** or gone, the export, the purge and the
deploy stop and say so.

- No dump was restored since the last good export (`account-state.log` has the
  first refusal): the database is right, write the file again with
  `$A/account-state.sh export --replace`.
- A restore is under way: put `journal/account-state.json.live`, or the file the
  last restore used (`journal/account-state.json.applied-<date>`, 30 days), in
  its place, and check what changed since by hand. With neither, move the
  damaged file out of the folder and follow _Without an account state_.
- The message lists deletion requests dated before the file: check them with
  their accounts (`SELECT id, deletion_requested_at FROM users`), clear those
  that shouldn't be there, then `$A/account-state.sh export --replace`.
- A damaged `.applied-<date>` file stops `apply` too: move it out of the folder.

Never use `--replace` on a restored database before those checks: the next purge
trusts it.

**Without an account state** (it was never exported, or is lost),
`begin-restore` stops the chain. If the database still answers, write down what
it says now:

```sql
SELECT id, revoked_at FROM devices WHERE revoked_at IS NOT NULL;
SELECT id, deletion_requested_at FROM users WHERE deletion_requested_at IS NOT NULL;
SELECT user_id FROM admin.suspensions;
SELECT id, key_epoch, sync_mode, home_device_id FROM pockets;
```

Then this chain instead. It opens the restore by hand first, so that no
scheduled export takes the restored database for the live one:

<!-- restore.test.sh: restore without a state -->

```bash
dump=/opt/pocket-backups/pocket-XXXX.sql.gz

ready &&
  gzip -t "$dump" &&
  mkdir -p ~/.pocket-admin/journal &&
  date -u +%Y-%m-%dT%H:%M:%SZ > ~/.pocket-admin/journal/restoring &&
  $C stop web &&
  console stop &&
  $D -d postgres -c 'CREATE DATABASE pocket_restored' &&
  gunzip -c "$dump" | $D -d pocket_restored --single-transaction >/dev/null &&
  POCKET_DB=pocket_restored $C run --rm -T migrate </dev/null &&
  $D -d pocket_restored -c 'DELETE FROM sessions; DELETE FROM pairings; DELETE FROM admin.sessions' &&
  $D -d postgres --single-transaction \
    -c 'ALTER DATABASE pocket RENAME TO pocket_before_restore' \
    -c 'ALTER DATABASE pocket_restored RENAME TO pocket' &&
  echo "Restored, without its account state: compare before the purge."
```

Compare with what you wrote down, and put it back by hand. Check each request
more than 30 days old with its owner: it may have been cancelled since the dump.
If a Pocket's epoch went down, don't go on before it is raised. Only then write
the first file, and purge:

<!-- restore.test.sh: first state -->

```bash
rm ~/.pocket-admin/journal/restoring &&
  $A/account-state.sh export --replace &&
  $A/jobs.sh --purge &&
  $C start web &&
  console start
```

To give up before the names are swapped:
`$D -d postgres -c 'DROP DATABASE IF EXISTS pocket_restored'`,
`rm ~/.pocket-admin/journal/restoring`, then start web and the console.

### Restores that need more

- **On a new server, or an empty cluster:** put the old server's
  `~/.pocket-admin/journal` in place first. The new cluster's empty `pocket` takes
  the live one's part: `begin-restore` says it can't be exported, and goes on.
  A dump from 15 December 2026 or later grants rights to the role `pocket_admin`,
  which a dump doesn't hold, and stops on `role "pocket_admin" does not exist`.
  Create it before the chain, then give it back its password (the one in
  `ADMIN_DATABASE_URL`, `~/.pocket-admin/.env.admin`):

  ```bash
  $D -d postgres -c 'CREATE ROLE pocket_admin'
  # after the chain, in an interactive psql: \password pocket_admin
  # then: ALTER ROLE pocket_admin LOGIN NOINHERIT;
  ```

- **A dump from before migration 0012** (the admin console, 15 December 2026):
  the migrations make the `admin` tables empty and `apply` fills the suspensions. The
  console's sign-up policy and passkeys are gone: provision the console again
  before opening sign-up.

## 6. Rollback

A deploy that broke the app is undone on the VPS, from `/opt/pocket`, with `C`
and `A` set as in section 5.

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

1. **Section 5's restore without its migration:** the old code needs the old
   tables. The dump brings its migration list, so the next deploy runs the
   migration again. Paste that section's settings first; what it says about a chain
   that stops holds here too.

   <!-- restore.test.sh: rollback -->

   ```bash
   dump=/opt/pocket-backups/pocket-XXXX.sql.gz

   ready &&
     gzip -t "$dump" &&
     $A/account-state.sh begin-restore &&
     $C stop web &&
     console stop &&
     $D -d postgres -c 'CREATE DATABASE pocket_restored' &&
     gunzip -c "$dump" | $D -d pocket_restored --single-transaction >/dev/null &&
     POCKET_DB=pocket_restored $A/account-state.sh apply &&
     $D -d postgres --single-transaction \
       -c 'ALTER DATABASE pocket RENAME TO pocket_before_restore' \
       -c 'ALTER DATABASE pocket_restored RENAME TO pocket' &&
     echo "Restored: pocket is the dump, pocket_before_restore the database it replaces."
   ```

2. **The two checks of section 5, then `$A/jobs.sh --purge`,** before the
   `git checkout` of step 3: when `A` is `/opt/pocket/deploy/admin`, the older
   commit may not have these scripts. Both work on the older tables. The account
   state keeps the key verifiers the older tables have no column for, and the
   next deploy puts them back.
3. **Start the old web:** the commands of the no-migration case above
   (`docker tag`, `git checkout`, `$C up -d --no-build --no-deps --wait web`),
   then the health check, and the console if the older tables have it. Drop
   `pocket_before_restore` once the app is checked (section 5).

`pocket-migrate:previous`, when the deploy found one to keep, is not needed
for either case. Keep `:previous` until the new version has been checked: the
next deploy replaces it (unless the running web is unhealthy).
