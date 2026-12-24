#!/usr/bin/env bash
# Run interactively over authenticated SSH. This is the only output of the one-time permit.
source "$(dirname "$0")/lib.sh"
[[ -t 1 ]] || { echo "Use an interactive terminal for activation." >&2; exit 1; }
if [[ "${1:-}" = --recover ]]; then
  echo "This will invalidate every administrator passkey and session."
  read -r -p "Type RECOVER POCKET ADMIN to continue: " phrase
  [[ "$phrase" = "RECOVER POCKET ADMIN" ]] || exit 1
  db -q -o /dev/null -f - < "$(dirname "$0")/recover.sql"
fi
[[ "$(db -Atc 'select count(*) from admin.credentials')" = 0 ]] || { echo "Already enrolled"; exit 1; }
permit=$(openssl rand -hex 32)
digest=$(printf '%s' "$permit" | sha256sum | cut -d' ' -f1)
db -qc "begin; delete from admin.challenges where purpose='enroll'; insert into admin.enrollment(digest,expires_at) values('$digest',now()+interval '15 minutes') on conflict(singleton) do update set digest=excluded.digest,expires_at=excluded.expires_at;commit;"
printf 'Single-use activation code (15 min)\n%s\n' "$permit"
