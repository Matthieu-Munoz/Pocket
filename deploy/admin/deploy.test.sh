#!/usr/bin/env bash
# Exercise the admin deploy script on throwaway checkouts, with no Docker, server or database.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export ADMIN_STATE_DIR="$tmp/state" STATEMENTS="$tmp/statements"
mkdir -p "$tmp/state" "$tmp/bin" "$tmp/repo/deploy/admin"
echo SET=1 > "$tmp/state/.env.admin"
cat > "$tmp/bin/docker" <<'STUB'
#!/usr/bin/env bash
case "$1 $2" in
  "image inspect") [[ "$3" = pocket-admin:0ld00000 ]] ;;
  "compose "*) echo "$ADMIN_IMAGE_TAG $*" >> "$STATEMENTS" ;;
esac
STUB
printf '#!/usr/bin/env bash\nprintf 403\n' > "$tmp/bin/curl"
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH"

cp "$here/deploy.sh" "$here/lib.sh" "$here/REVISION" "$tmp/repo/deploy/admin/"
cp "$here/../../.gitattributes" "$tmp/repo/"
repo() { git -C "$tmp/repo" -c user.name=test -c user.email=test@example.org -c core.hooksPath=/dev/null "$@"; }
repo init -q
repo add -A
repo commit -qm one
commit=$(repo rev-parse HEAD)

deploy() { : > "$STATEMENTS"; bash "$1/deploy/admin/deploy.sh" "${@:2}" > "$tmp/out" 2>&1; }
started() { grep -q "^$1 .* build admin" "$STATEMENTS" && grep -q "^$1 .* --no-build admin" "$STATEMENTS"; }
refused() { grep -q "$1" "$tmp/out" && [[ ! -s "$STATEMENTS" ]]; }

deploy "$tmp/repo"
started "${commit:0:8}"
[[ "$(cat "$tmp/state/current")" = "${commit:0:8}" ]]
echo "PASS a clean checkout is tagged with its commit"

mkdir "$tmp/release"
repo archive HEAD | tar -x -C "$tmp/release"
deploy "$tmp/release"
started "${commit:0:8}"
ADMIN_IMAGE_TAG=${commit:0:7} deploy "$tmp/release"
started "${commit:0:8}"
echo "PASS an extracted release knows its commit"

ADMIN_IMAGE_TAG=0ld00000 deploy "$tmp/release" && exit 1
refused "not 0ld00000"
echo "PASS another commit's tag is refused"

touch "$tmp/repo/extra"
deploy "$tmp/repo" && exit 1
refused "Uncommitted changes"
rm -rf "$tmp/repo/.git"
deploy "$tmp/repo" && exit 1
refused "commit is unknown"
echo "PASS an uncommitted or unknown tree is refused"

ADMIN_IMAGE_TAG=0ld00000 deploy "$tmp/release" --rollback
grep -q '^0ld00000 .* --no-build admin' "$STATEMENTS"
! grep -q ' build admin' "$STATEMENTS" || exit 1
ADMIN_IMAGE_TAG=gone0000 deploy "$tmp/release" --rollback && exit 1
refused "No pocket-admin:gone0000 image"
echo "PASS a rollback starts an image that is here, and only that"
