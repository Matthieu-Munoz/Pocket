#!/usr/bin/env bash
# Idempotent initialization. Only the migration owner can change public_enabled.
source "$(dirname "$0")/lib.sh"
: "${ADMIN_OWNER_EMAIL:?Set the exact Access owner address}"
: "${CF_ACCESS_AUD:?Set the Access application audience}"
[[ "$ADMIN_OWNER_EMAIL" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+$ && "$CF_ACCESS_AUD" =~ ^[0-9a-f]{64}$ ]]
[[ "$(db -Atc "select to_regclass('admin.policy') is not null")" = t ]]
if [[ ! -e "$ADMIN_ENV_FILE" ]]; then
  password=$(openssl rand -hex 32)
  tmp=$(mktemp "$state/env.XXXXXXXX")
  trap 'rm -f "$tmp"' EXIT
  cat > "$tmp" <<ENV
ADMIN_ORIGIN=https://admin.pocket-app.fr
ADMIN_PORT=3501
ADMIN_OWNER_EMAIL=$ADMIN_OWNER_EMAIL
ADMIN_DATABASE_URL=postgres://pocket_admin:$password@db:5432/pocket
CF_ACCESS_TEAM_DOMAIN=matthieu.cloudflareaccess.com
CF_ACCESS_AUD=$CF_ACCESS_AUD
ADMIN_SESSION_SECRET=$(openssl rand -hex 48)
WEBAUTHN_RP_ID=admin.pocket-app.fr
ENV
  printf "create role pocket_admin login nosuperuser nocreatedb nocreaterole noinherit password '%s';\n" "$password" | db -q
  mv "$tmp" "$ADMIN_ENV_FILE"
fi
grep -qxF "CF_ACCESS_AUD=$CF_ACCESS_AUD" "$ADMIN_ENV_FILE"
grep -qxF "ADMIN_OWNER_EMAIL=$ADMIN_OWNER_EMAIL" "$ADMIN_ENV_FILE"
db -q -v role=pocket_admin --single-transaction -f - < "$root/deploy/admin/grants.sql"
# Seed only once. Never resurrect an address manually removed from the dashboard.
web exec -T web node -e '
const env=process.env;
const capacity=Number(env.POCKET_MAX_USERS?.trim()||50);
if(!Number.isInteger(capacity)||capacity<0||capacity>10000000)process.exit(1);
const list=(env.POCKET_SIGNUP_ALLOWLIST||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
const payload=Buffer.from(JSON.stringify(list)).toString("base64");
console.log("BEGIN; SELECT pg_advisory_xact_lock(hashtextextended($$pocket/sign-up$$,0)); WITH created AS (INSERT INTO admin.policy(mode,capacity) VALUES ($$invite$$,"+capacity+") ON CONFLICT DO NOTHING RETURNING singleton) INSERT INTO admin.approvals(email) SELECT jsonb_array_elements_text(convert_from(decode($$"+payload+"$$,$$base64$$),$$UTF8$$)::jsonb) FROM created ON CONFLICT DO NOTHING; COMMIT;");
' | db -q >/dev/null
case "${ADMIN_ENABLE_PUBLIC:-0}" in
  1) db -qc 'update admin.policy set public_enabled=true where not public_enabled' ;;
  0) db -qc "update admin.policy set public_enabled=false,mode=case when mode='open' then 'invite' else mode end,revision=revision+1 where public_enabled" ;;
  *) exit 1 ;;
esac
