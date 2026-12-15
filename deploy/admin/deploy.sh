#!/usr/bin/env bash
# Deploy only the admin service. Set ADMIN_IMAGE_TAG to a verified revision.
source "$(dirname "$0")/lib.sh"
: "${ADMIN_IMAGE_TAG:?Use a unique version for this build}"
export ADMIN_IMAGE_TAG
test -s "$ADMIN_ENV_FILE"
if [[ "${1:-}" != --rollback ]]; then dashboard build admin; fi
previous=$(dashboard ps -q admin)
if [[ -n "$previous" ]]; then docker inspect -f '{{.Config.Image}}' "$previous" > "$state/previous"; fi
dashboard up -d --wait --wait-timeout 80 --no-build admin
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3501/api/admin/auth/state)" = 403
printf '%s\n' "$ADMIN_IMAGE_TAG" > "$state/current"
