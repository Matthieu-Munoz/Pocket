#!/usr/bin/env bash
# Deploy only the admin service, as the commit this release was made from.
#   deploy/admin/deploy.sh                                     build and start it
#   ADMIN_IMAGE_TAG=<tag> deploy/admin/deploy.sh --rollback    start an image already here
# The image tag is the commit's first eight characters: read from REVISION in a
# release extracted from `git archive`, from a clean HEAD in a git checkout.
source "$(dirname "$0")/lib.sh"
refuse() { echo "$*" >&2; exit 1; }
if [[ "${1:-}" = --rollback ]]; then
  : "${ADMIN_IMAGE_TAG:?Name the image tag to go back to}"
  docker image inspect "pocket-admin:$ADMIN_IMAGE_TAG" >/dev/null 2>&1 ||
    refuse "No pocket-admin:$ADMIN_IMAGE_TAG image here: run deploy/admin/deploy.sh from that release instead."
else
  revision=$(cat "$root/deploy/admin/REVISION")
  if [[ ! "$revision" =~ ^[0-9a-f]{40}$ ]]; then
    [[ -e "$root/.git" ]] || refuse "Neither a git checkout nor a git archive: the commit is unknown."
    changes=$(git -C "$root" status --porcelain) || refuse "Could not read the state of $root."
    [[ -z "$changes" ]] || refuse "Uncommitted changes in $root: the image would not be its commit."
    revision=$(git -C "$root" rev-parse HEAD)
  fi
  [[ "$revision" = "${ADMIN_IMAGE_TAG:-}"* ]] ||
    refuse "This release is $revision, not $ADMIN_IMAGE_TAG."
  ADMIN_IMAGE_TAG=${revision:0:8}
fi
export ADMIN_IMAGE_TAG
test -s "$ADMIN_ENV_FILE"
if [[ "${1:-}" != --rollback ]]; then dashboard build admin; fi
previous=$(dashboard ps -q admin)
if [[ -n "$previous" ]]; then docker inspect -f '{{.Config.Image}}' "$previous" > "$state/previous"; fi
dashboard up -d --wait --wait-timeout 80 --no-build admin
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3501/api/admin/auth/state)" = 403
printf '%s\n' "$ADMIN_IMAGE_TAG" > "$state/current"
echo "pocket-admin:$ADMIN_IMAGE_TAG runs"
