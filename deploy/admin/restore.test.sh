#!/usr/bin/env bash
# A full restore (deploy/README.md, section 5) on throwaway local containers:
# compose.prod.yml itself, a real pg_dump, and the guide's own commands (the
# blocks it marks `restore.test.sh: <name>`). Never touches the deployed stack: its own project, images, volume
# and folders, all removed at the end.
#
#   deploy/admin/restore.test.sh            builds the migrate and jobs images
#   RESTORE_TEST_WEB=1 …                    the web image too, and checks it serves,
#                                           instead of a dump per migration
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
root=$PWD
work=$(mktemp -d "$HOME/.pocket-restore-test.XXXXXX") # a folder Docker may mount
project="pocket-restore-test-$$"
image="pocket-restore-test"
export COMPOSE_PROJECT_NAME="$project" POCKET_NETWORK="${project}_default"
export POCKET_DIR="$work" POCKET_BACKUP_DIR="$work/backups" ADMIN_STATE_DIR="$work/state"
port=${RESTORE_TEST_PORT:-3597}
C=(docker compose -p "$project" -f "$work/compose.prod.yml" --env-file "$work/.env.production")
cleanup() {
  "${C[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
  docker image rm "$image-web:$$" "$image-migrate:$$" "$image-jobs:$$" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
pass() { echo "PASS $*"; }
fail() { echo "FAIL $*" >&2; exit 1; }
is() { [[ "$2" == "$3" ]] || fail "$1: expected '$3', got '$2'"; pass "$1"; }

mkdir -p "$work/downloads" "$work/bin" "$work/deploy/admin"
sed -e "s#image: pocket-web:latest#image: $image-web:$$#" \
  -e "s#image: pocket-migrate:latest#image: $image-migrate:$$#" compose.prod.yml > "$work/compose.prod.yml"
cat > "$work/.env.production" <<ENV
POSTGRES_PASSWORD=local
WEB_PORT=$port
GOOGLE_CLIENT_ID=test.apps.googleusercontent.com
AUTH_COOKIE_SECRET=local
IP_HASH_SALT=local
POCKET_LEGACY_OWNER=owner@example.org
ENV
# The scripts as they are, but for the jobs image's name.
cp deploy/admin/{lib,jobs,account-state}.sh "$work/deploy/admin/"
sed -i.bak "s#^jobs_image=.*#jobs_image=$image-jobs:$$#" "$work/deploy/admin/lib.sh"
# The server's tools a Mac lacks.
command -v flock >/dev/null || printf '#!/bin/sh\nexit 0\n' > "$work/bin/flock"
if ! df -B1 --output=avail / >/dev/null 2>&1; then
  printf '#!/bin/sh\necho 9000\n' > "$work/bin/df"
  printf '#!/bin/sh\necho 1711111111.0\n' > "$work/bin/find"
fi
chmod -R u+x "$work/bin"
A() { local script=$1; shift; PATH="$work/bin:$PATH" bash "$work/deploy/admin/$script" "$@"; }

echo "Building the images…"
docker build --quiet --target migrate -t "$image-migrate:$$" "$root" >/dev/null
docker build --quiet --target admin-jobs -t "$image-jobs:$$" "$root" >/dev/null
[[ -z "${RESTORE_TEST_WEB:-}" ]] || docker build --quiet --target web -t "$image-web:$$" "$root" >/dev/null

"${C[@]}" up -d --wait db >/dev/null 2>&1
migrate() { "${C[@]}" run --rm -T "$@" migrate >"$work/migrate.log" 2>&1 </dev/null || { cat "$work/migrate.log" >&2; fail "the migrations did not run"; }; }
migrate
pass "the migrations run in the locked container"
sql() { "${C[@]}" exec -T db psql -X -q -v ON_ERROR_STOP=1 -At -U pocket -d pocket "$@"; }
sql -c 'create role pocket_admin'
newest() { ls -t "$work"/backups/pocket-*.sql.gz | head -1; }
# The guide's block $1, with the dump $2 and this rehearsal's folders.
block() {
  awk -v mark="<!-- restore.test.sh: $1 -->" '
    index($0, mark) { found = 1; next }
    found && /^ *```bash$/ { inside = 1; next }
    inside && /^ *```$/ { exit }
    inside' deploy/README.md |
    sed -e "s#/opt/pocket-backups/pocket-XXXX.sql.gz#${2:-}#" -e "s#~/.pocket-admin#$work/state#g"
}
guide() {
  local commands
  commands=$(block "$@")
  [[ -n "$commands" ]] || fail "deploy/README.md has no block $1"
  {
    block settings | grep -vE '^(cd|A=|ls) *'
    echo "A='$work/deploy/admin'"
    echo "$commands"
  } > "$work/guide.sh"
  (cd "$work" && PATH="$work/bin:$PATH" bash guide.sh </dev/null)
}
[[ $(block settings | grep -cE '^(cd /opt|A=|ls -t|set|C=|D=)') = 6 ]] || fail "the guide's settings changed"
# No web container but at the end, and a console only while $work/console is
# there. Never the machine's own.
cat > "$work/bin/docker" <<SHIM
#!/bin/sh
case "\$*" in
  *" start web") exit 0 ;;
  *pocket-admin-admin-1*)
    [ -e "$work/console" ] || { echo "No such container" >&2; exit 1; }
    echo "\$1" >> "$work/console"; exit 0 ;;
esac
exec "$(command -v docker)" "\$@"
SHIM
chmod u+x "$work/bin/docker" "$work"/deploy/admin/*.sh
postgres() { "${C[@]}" exec -T db psql -X -q -At -U pocket -d postgres -v ON_ERROR_STOP=1 "$@"; }
databases() { postgres -c "select string_agg(datname, ' ' order by datname) from pg_database where datname like 'pocket%'"; }
oid() { postgres -c "select oid from pg_database where datname = 'pocket'"; }

# Five accounts, n = 1..5: user, Pocket, device and session share the number.
#   1 its device is removed after the dump     2 its key is rotated
#   3 its deletion is cancelled                4 it is suspended and asks to go
#   5 it turns sync off
sql <<'SQL'
create function pg_temp.id(kind text, n int) returns uuid language sql as
  $$ select (lpad(to_hex(n), 8, '0') || '-0000-4000-8000-' || lpad(kind, 12, '0'))::uuid $$;
insert into users(id, email, name, updated_at, deletion_requested_at)
  select pg_temp.id('a', n), 'u' || n || '@example.org', 'U', now(),
    case when n = 3 then now() - interval '31 days' end from generate_series(1, 5) n;
insert into pockets(id, last_seq) select pg_temp.id('b', n), 1 from generate_series(1, 5) n;
insert into pocket_members(pocket_id, user_id) select pg_temp.id('b', n), pg_temp.id('a', n) from generate_series(1, 5) n;
insert into devices(id, pocket_id, user_id, platform, label, public_key)
  select pg_temp.id('c', n), pg_temp.id('b', n), pg_temp.id('a', n), 'android', 'D', '\x00' from generate_series(1, 5) n;
insert into sessions(user_id, device_id, token_hash, client, expires_at)
  select pg_temp.id('a', n), pg_temp.id('c', n), 'hash' || n, 'mobile', now() + interval '1 year' from generate_series(1, 5) n;
insert into sync_records(pocket_id, slot, epoch, hlc, seq, blob, size)
  select pg_temp.id('b', n), '\x01', 1, 'h', 1, '\x0102', 2 from generate_series(1, 5) n;
insert into key_envelopes(pocket_id, kind, epoch, blob) select pg_temp.id('b', n), 'recovery', 1, '\x01' from generate_series(1, 5) n;
SQL
u() { printf '%08x-0000-4000-8000-%012s' "$2" "$1" | tr ' ' 0; }

A account-state.sh export >/dev/null
bash deploy/backup.sh >/dev/null
dump=$(newest)

# What happens after the dump.
sql <<SQL
update devices set revoked_at = now() where id = '$(u c 1)';
delete from sessions where device_id = '$(u c 1)';
update pockets set key_epoch = 2, key_verifier = sha256('k2') where id = '$(u b 2)';
delete from sync_records where pocket_id = '$(u b 2)';
delete from key_envelopes where pocket_id = '$(u b 2)';
update users set deletion_requested_at = null, updated_at = now() where id = '$(u a 3)';
insert into admin.suspensions(user_id) values ('$(u a 4)');
update users set deletion_requested_at = now(), updated_at = now() where id = '$(u a 4)';
update pockets set sync_mode = 'local', home_device_id = '$(u c 5)' where id = '$(u b 5)';
delete from sync_records where pocket_id = '$(u b 5)';
delete from key_envelopes where pocket_id = '$(u b 5)';
SQL

A account-state.sh begin-restore >/dev/null
if A account-state.sh export 2>/dev/null; then fail "an export ran with the restore open"; fi
if A jobs.sh --purge 2>/dev/null; then fail "a purge ran with the restore open"; fi
A account-state.sh cancel-restore >/dev/null
is "no purge and no export with a restore open" "$(sql -c 'select count(*) from users')" 5

guide restore "$dump"
is "the restored database took the live one's name" "$(databases)" "pocket pocket_before_restore"
guide purge
guide drop
is "the replaced one is dropped" "$(databases)" pocket

is "no session survives" "$(sql -c 'select count(*) from sessions')" 0
is "the removed device stays removed" "$(sql -c "select revoked_at is not null from devices where id = '$(u c 1)'")" t
is "the rotated Pocket is at its epoch, with the key's verifier" \
  "$(sql -c "select key_epoch || ' ' || (key_verifier = sha256('k2')) from pockets where id = '$(u b 2)'")" "2 true"
is "the retired key's rows are gone" \
  "$(sql -c "select (select count(*) from sync_records where pocket_id = '$(u b 2)') + (select count(*) from key_envelopes where pocket_id = '$(u b 2)')")" 0
is "the account whose deletion was cancelled is there" \
  "$(sql -c "select deletion_requested_at is null from users where id = '$(u a 3)'")" t
is "the suspended account is suspended, its request kept" \
  "$(sql -c "select (select count(*) from admin.suspensions) || ' ' || (deletion_requested_at is not null) from users where id = '$(u a 4)'")" "1 true"
is "sync is off again, the server copy gone" \
  "$(sql -c "select sync_mode || ' ' || home_device_id || ' ' || (select count(*) from sync_records r where r.pocket_id = p.id) from pockets p where id = '$(u b 5)'")" \
  "local $(u c 5) 0"
is "an untouched Pocket keeps its copy" "$(sql -c "select count(*) from sync_records where pocket_id = '$(u b 1)'")" 1
A account-state.sh export >/dev/null
pass "the exports go on"

if A account-state.sh apply 2>/dev/null; then fail "the account state was applied with no restore open"; fi
pass "nothing is applied with no restore open"

# A dump cut short, then one that fails halfway: the live database is untouched.
live=$(oid)
head -c 2000 "$dump" > "$work/backups/short.gz"
if guide restore "$work/backups/short.gz" >/dev/null 2>&1; then fail "a dump cut short was restored"; fi
is "a dump cut short stops before anything" "$(databases) $(oid) $(ls "$work/state/journal" | grep -c restoring || true)" "pocket $live 0"
{ gunzip -c "$dump"; echo 'select nothing_like_this;'; } | gzip > "$work/backups/wrong.gz"
if guide restore "$work/backups/wrong.gz" >/dev/null 2>&1; then fail "a dump that fails was restored"; fi
is "a dump that fails leaves the live database" "$(databases) $(oid)" "pocket pocket_restored $live"
guide "give up" >/dev/null
is "the restore is given up" "$(databases) $(oid)" "pocket $live"

# A checkout from before POCKET_DB: nothing starts.
cp "$work/compose.prod.yml" "$work/compose.kept.yml"
sed 's#/${POCKET_DB:-pocket}#/pocket#; /POCKET_DB/d' "$work/compose.kept.yml" > "$work/compose.prod.yml"
if guide restore "$dump" >"$work/chain.log" 2>&1; then fail "restored without POCKET_DB"; fi
grep -q 'has no POCKET_DB' "$work/chain.log" || fail "no word of POCKET_DB"
is "a compose file without POCKET_DB stops before anything" \
  "$(databases) $(ls "$work/state/journal" | grep -c restoring || true)" "pocket 0"
mv "$work/compose.kept.yml" "$work/compose.prod.yml"

# A connection left open on the live database.
before=$(sql -c 'select id, updated_at, deletion_requested_at from users order by 1')
left_open() {
  "${C[@]}" exec -T db psql -X -q -U pocket -d pocket -c 'select pg_sleep(600)' >/dev/null 2>&1 </dev/null &
  for _ in $(seq 50); do
    [[ $(postgres -c "select count(*) from pg_stat_activity where datname = 'pocket'") = 0 ]] || return 0
    sleep 0.2
  done
  fail "no connection was left open"
}
close_it() { postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = 'pocket'" >/dev/null; wait; }
refused_swap() {
  left_open
  if guide restore "$dump" >"$work/chain.log" 2>&1; then fail "the names were swapped under a connection"; fi
  grep -q 'is being accessed by other users' "$work/chain.log" || { cat "$work/chain.log" >&2; fail "it stopped elsewhere"; }
  if grep -q '^Restored' "$work/chain.log"; then fail "it said Restored"; fi
  is "a connection left open: the live database is untouched" \
    "$(databases) $(oid) $(sql -c 'select id, updated_at, deletion_requested_at from users order by 1')" \
    "pocket pocket_restored $live $before"
  if A jobs.sh --purge >/dev/null 2>&1; then fail "a purge ran between apply and the swap"; fi
  close_it
}
# What giving up must not change.
sql <<SQL
insert into sessions(user_id, device_id, token_hash, client, expires_at)
  values ('$(u a 1)', '$(u c 2)', 'kept', 'mobile', now() + interval '1 year');
insert into admin.suspensions(user_id) values ('$(u a 2)');
SQL
kept() { sql -c 'select token_hash from sessions' -c 'select user_id, since from admin.suspensions order by 1' -c 'select id, key_epoch, sync_mode from pockets order by 1'; }
kept_before=$(kept)
given_up() {
  guide "give up" >/dev/null
  is "given up $1: the live database is as it was" "$(databases) $(oid) $(kept)" "pocket $live $kept_before"
  A account-state.sh export >/dev/null
  pass "given up $1: the exports go on"
}
ls "$work/state/journal" | grep -q '\.applied-' || fail "no older applied file"
if guide restore "$work/backups/wrong.gz" >/dev/null 2>&1; then fail "a dump that fails was restored"; fi
given_up "before apply"
touch "$work/console"
refused_swap
[[ "$(A jobs.sh)" == *"swap the names"* ]] || fail "the database waiting for its name isn't reported"
given_up "after apply"
is "the console is stopped, then started" "$(paste -sd' ' "$work/console")" "container stop container start"
rm "$work/console"
refused_swap
postgres -c 'DROP DATABASE pocket_restored'
refused_swap
given_up "after two tries"
refused_swap
guide swap
guide purge >/dev/null
is "swapped once it is closed" "$(databases)" "pocket pocket_before_restore"
[[ "$(oid)" != "$live" ]] || fail "the live database kept its name"
[[ "$(A jobs.sh)" == *pocket_before_restore* ]] || fail "the copy left behind isn't reported"
pass "the copy left behind is reported"
guide drop

# A dump loaded without begin-restore: neither exported nor purged, and
# begin-restore after it still ends well.
bash deploy/backup.sh >/dev/null
sql -c "insert into admin.suspensions(user_id) values ('$(u a 1)')"
A account-state.sh export >/dev/null
postgres -c 'ALTER DATABASE pocket RENAME TO pocket_before_restore' -c 'CREATE DATABASE pocket'
gunzip -c "$(newest)" | sql --single-transaction >/dev/null
if A account-state.sh export 2>/dev/null; then fail "an earlier database was exported"; fi
if A jobs.sh --purge 2>/dev/null; then fail "an earlier database was purged"; fi
A account-state.sh begin-restore >/dev/null 2>&1
A account-state.sh apply >/dev/null
A jobs.sh --purge >/dev/null
is "a restore opened after the dump keeps the later suspension" \
  "$(sql -c "select count(*) from admin.suspensions where user_id = '$(u a 1)'")" 1
guide drop

# No account state: no scheduled export takes the restored database for the live
# one, and the first file is written when the operator says so.
bash deploy/backup.sh >/dev/null
rm -rf "$work/state/journal"
guide "restore without a state" "$(newest)" >/dev/null 2>&1
if A account-state.sh export 2>/dev/null; then fail "a restored database was exported"; fi
if A jobs.sh --purge 2>/dev/null; then fail "a restored database was purged"; fi
is "without an account state, nothing is written before the check" \
  "$(databases) $(ls "$work/state/journal") $(sql -c 'select count(*) from sessions')" \
  "pocket pocket_before_restore restoring 0"
guide "first state" >/dev/null
A account-state.sh export >/dev/null
pass "without an account state, the first file follows the check"
guide drop

# One dump per migration, the first to the last. From 0008 it holds accounts,
# n = 1..5: 1 its deletion is cancelled after the dump, 2 its device is
# removed, 3 its key is replaced, 4 it turns sync on, 5 it turns sync off.
levels=$(docker run --rm --entrypoint node "$image-migrate:$$" -e \
  'for (const e of require("/app/packages/db/drizzle/meta/_journal.json").entries) console.log(e.tag)')
state_of() {
  sql -c "select u.id, deletion_requested_at is null from users u order by 1" \
    -c "select id, key_epoch, sync_mode, home_device_id, encode(key_verifier, 'hex') from pockets order by 1" \
    -c "select id, revoked_at is null, stopped_at is null, encode(home_key_verifier, 'hex') from devices order by 1"
}
# $1: the migration's tag; $2: `rollback` to stay on its tables at first.
level() {
  local n=$((10#${1%%_*})) folder="$work/drizzle-$1" live
  rm -rf "$folder" "$work/state/journal"
  cp -R packages/db/drizzle "$folder"
  node -e '
    const fs = require("fs"), file = process.argv[1] + "/meta/_journal.json";
    const journal = JSON.parse(fs.readFileSync(file, "utf8"));
    journal.entries = journal.entries.filter((e) => e.idx <= Number(process.argv[2]));
    fs.writeFileSync(file, JSON.stringify(journal));' "$folder" "$n"
  chmod -R a+rX "$folder"
  "${C[@]}" exec -T db psql -X -q -U pocket -d postgres -v ON_ERROR_STOP=1 \
    -c 'DROP DATABASE pocket WITH (FORCE)' -c 'CREATE DATABASE pocket'
  migrate -v "$folder:/app/packages/db/drizzle:ro"
  if ((n >= 8)); then
    sql <<'SQL'
create function pg_temp.id(kind text, n int) returns uuid language sql as
  $$ select (lpad(to_hex(n), 8, '0') || '-0000-4000-8000-' || lpad(kind, 12, '0'))::uuid $$;
insert into users(id, email, name, updated_at, deletion_requested_at)
  select pg_temp.id('a', n), 'u' || n || '@example.org', 'U', now(),
    case when n = 1 then now() - interval '31 days' end from generate_series(1, 5) n;
insert into pockets(id, last_seq) select pg_temp.id('b', n), 1 from generate_series(1, 5) n;
insert into pocket_members(pocket_id, user_id) select pg_temp.id('b', n), pg_temp.id('a', n) from generate_series(1, 5) n;
insert into devices(id, pocket_id, user_id, platform, label, public_key)
  select pg_temp.id('c', n), pg_temp.id('b', n), pg_temp.id('a', n), 'android', 'D', '\x00' from generate_series(1, 5) n;
insert into sessions(user_id, device_id, token_hash, client, expires_at)
  select pg_temp.id('a', n), pg_temp.id('c', n), 'hash' || n, 'mobile', now() + interval '1 year' from generate_series(1, 5) n;
update pockets set sync_mode = 'local', home_device_id = pg_temp.id('c', 4) where id = pg_temp.id('b', 4);
SQL
  fi
  bash deploy/backup.sh >/dev/null
  migrate
  if ((n >= 8)); then
    sql <<SQL
update users set deletion_requested_at = null, updated_at = now() where id = '$(u a 1)';
update devices set revoked_at = now() where id = '$(u c 2)';
update pockets set key_epoch = 2, key_verifier = sha256('k2') where id = '$(u b 3)';
update pockets set sync_mode = 'cloud', home_device_id = null, key_verifier = sha256('k4') where id = '$(u b 4)';
update devices set home_key_verifier = sha256('k4') where id = '$(u c 4)';
update pockets set sync_mode = 'local', home_device_id = '$(u c 5)' where id = '$(u b 5)';
SQL
  fi
  live=$(state_of)
  guide "${2:-restore}" "$(newest)" >"$work/chain.log" 2>&1 || { cat "$work/chain.log" >&2; fail "the restore of a dump at $1"; }
  guide purge >/dev/null
  if [[ "${2:-}" = rollback ]]; then migrate; fi
  A account-state.sh export >/dev/null
  if ((n >= 8)); then
    is "a dump at $1${2:+, $2}: the account state is the live one" "$(state_of)" "$live"
    is "a dump at $1${2:+, $2}: no session" "$(sql -c 'select count(*) from sessions')" 0
  else
    is "a dump at $1, from before accounts" "$(sql -c 'select count(*) from users')" 0
  fi
  guide drop
  rm -rf "$folder" "$(newest)"
}
if [[ -z "${RESTORE_TEST_WEB:-}" ]]; then
  for tag in $levels; do level "$tag"; done
  level "$(grep '^0015' <<<"$levels")" rollback
fi

if [[ -n "${RESTORE_TEST_WEB:-}" ]]; then
  "${C[@]}" up -d --no-build --wait web >/dev/null 2>&1 || { "${C[@]}" logs web; fail "web did not become healthy"; }
  for path in /connexion /confidentialite /compte/supprimer /api/health; do
    is "web serves $path" "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port$path")" 200
  done
  is "the image optimizer is off" \
    "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/_next/image?url=%2Ficon-192.png&w=384&q=75")" 404
  is "web can write in its own folders only" \
    "$("${C[@]}" exec -T web sh -c 'touch /app/x 2>/dev/null && echo yes || echo no')" no
  head -c 300000 /dev/urandom > "$work/downloads/pocket.apk"
  apk="http://127.0.0.1:$port/pocket.apk"
  is "HEAD /pocket.apk answers as the file" \
    "$(curl -sI -o /dev/null -w '%{http_code} %{content_type}' "$apk")" "200 application/vnd.android.package-archive"
  for _ in $(seq 20); do
    curl -sI -o /dev/null "$apk"
    curl -s -o /dev/null --max-time 0.002 "$apk" || true
  done
  is "GET /pocket.apk sends the file" "$(curl -s "$apk" | cksum)" "$(cksum < "$work/downloads/pocket.apk")"
  sleep 1
  is "no answer leaves the APK open" \
    "$("${C[@]}" exec -T web sh -c 'ls -l /proc/1/fd | grep -c pocket.apk || true')" 0
  if "${C[@]}" logs web 2>&1 | grep -Ei 'EROFS|EACCES|ENOSPC|read-only file system'; then
    fail "web tried to write where it can't"
  fi
  pass "web's log holds no refused write"
fi
echo "Verified a full restore."
