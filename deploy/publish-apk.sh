#!/usr/bin/env bash
# Build the Android release APK against production and publish it at
# https://pocket-app.fr/pocket.apk. No web redeploy needed: the web
# container serves /opt/pocket/downloads/pocket.apk, mounted read-only.
#
#   ./deploy/publish-apk.sh                  build HEAD, check it, upload it
#   POCKET_APK_COMMIT=<commit> ./deploy/publish-apk.sh path/to/app.apk
#                                            check and upload an APK you already built
#   ./deploy/publish-apk.sh --dry-run [apk]  build and check only: production is
#                                            not contacted, nothing is uploaded
#                                            (a build may download packages)
#
# Building refuses a dirty tree, or a HEAD that isn't the commit production
# reports in /api/health's "version": the app must match the API it talks to.
# It runs in a worktree of its own, on the lockfile's dependencies and with a
# short list of environment variables, so nothing of this checkout that git
# doesn't hold (node_modules, .env) or of this shell reaches the APK. The
# result is kept in downloads/ (gitignored).
# POCKET_SSH is an SSH host alias from ~/.ssh/config (default: pocket-vps).
# Needs a JDK 17 to 25 (README, Prerequisites): on macOS this script falls back
# to Android Studio's bundled one.
#
# Every APK, built here or given, must be Pocket's package, not debuggable,
# signed with the release key, talking to production, without the development
# pages, and carry its commit's version code; the server checks the file's
# SHA-256 before it replaces the published one.
#
# Signing (Phase 6): the APK is signed with Pocket's own release key, never the
# template's public debug key, so only this key can ship an update Android
# accepts. POCKET_KEYSTORE (default ~/.config/pocket/pocket-release.jks); its
# password from POCKET_KEYSTORE_PASSWORD, or the macOS Keychain item
# "pocket-release-keystore". Every APK, built here or given, must carry the
# certificate pinned below. The key is never changed: losing it means every
# phone has to uninstall Pocket once to take a new one.
#
# Version code (Phase 6, in-app update): a build here gets
# POCKET_VERSION_CODE = the number of commits on HEAD (it only grows, since
# main only moves forward); a phone offers an update when the published code
# is higher than its own. Any APK, built here or given, whose version code is
# lower than the published record's (POCKET_RELEASE_URL, default
# $URL/api/app/release) is refused: no phone would ever take it.
#
# Release record (Phase 6): after the APK, the script writes pocket.apk.json
# beside it ({ versionCode, versionName, commit, sha256, size, publishedAt }),
# which the web serves as GET /api/app/release for the app's update check.
# POCKET_APK_COMMIT names the commit of an APK given on the command line: one
# production runs or already contains.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${POCKET_SSH:-pocket-vps}"
DIR="${POCKET_DIR:-/opt/pocket}"
URL=https://pocket-app.fr
# SHA-256 of the release certificate (CN=Pocket), created 11 December 2026.
CERT_SHA256=759dd0bbf7bd1172c3aceb7f33a819e33bfe0953b1b087138b74b8772d7c95c2

studio_jbr="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
if [[ -z "${JAVA_HOME:-}" && -d "$studio_jbr" ]]; then export JAVA_HOME="$studio_jbr"; fi
apksigner="$(ls -d "${ANDROID_HOME:-$HOME/Library/Android/sdk}"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)"
[[ -x "$apksigner" ]] || { echo "No apksigner under \$ANDROID_HOME/build-tools" >&2; exit 1; }
aapt2="$(dirname "$apksigner")/aapt2"
[[ -x "$aapt2" ]] || { echo "No aapt2 beside $apksigner" >&2; exit 1; }
RELEASE_URL="${POCKET_RELEASE_URL:-$URL/api/app/release}"
PACKAGE=fr.matthieumnz.pocket

die() { echo "$*" >&2; exit 1; }

dry_run=""
if [[ "${1:-}" == --dry-run ]]; then dry_run=1; shift; fi
[[ "${1:-}" != -* && $# -le 1 ]] || die "Usage: $0 [--dry-run] [path/to/app.apk]"
[[ $# -eq 0 || -n "$1" ]] || die "The APK's path is empty; to build one, give no path."
apk="${1:-}"

work="$(mktemp -d)"
cleanup() {
  if [[ -d "$work/tree" ]]; then git worktree remove --force "$work/tree" >/dev/null 2>&1 || true; fi
  rm -rf "$work"
}
trap cleanup EXIT

# The full hash of the commit production runs.
deployed_commit() {
  local version
  version="$(curl -fsS "$URL/api/health" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).version))')" ||
    die "Could not read the deployed version from $URL/api/health"
  git rev-parse -q --verify "${version}^{commit}" 2>/dev/null ||
    die "Production runs $version, which this checkout doesn't have: git fetch first."
}

if [[ -z "$apk" ]]; then
  [[ -z "$(git status --porcelain)" ]] ||
    die "Working tree is dirty; the APK would not be the deployed commit. Commit or stash first."
  commit="$(git rev-parse HEAD)"
  if [[ -z "$dry_run" ]]; then
    deployed="$(deployed_commit)"
    [[ "$deployed" == "$commit" ]] ||
      die "HEAD is ${commit:0:8} but production runs ${deployed:0:8}: check out ${deployed:0:8} (or deploy first)."
  fi
  export POCKET_KEYSTORE="${POCKET_KEYSTORE:-$HOME/.config/pocket/pocket-release.jks}"
  [[ -f "$POCKET_KEYSTORE" ]] || die "No release keystore at $POCKET_KEYSTORE"
  if [[ -z "${POCKET_KEYSTORE_PASSWORD:-}" ]]; then
    POCKET_KEYSTORE_PASSWORD="$(security find-generic-password -a pocket -s pocket-release-keystore -w 2>/dev/null)" ||
      die "No POCKET_KEYSTORE_PASSWORD and no Keychain item pocket-release-keystore"
    export POCKET_KEYSTORE_PASSWORD
  fi
  POCKET_VERSION_CODE="$(git rev-list --count HEAD)"
  export POCKET_VERSION_CODE
  export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
  echo "Building the release APK (${commit:0:8}, version code $POCKET_VERSION_CODE) for $URL"
  git -c core.hooksPath=/dev/null worktree add --quiet --detach "$work/tree" "$commit"
  # Only these variables, by name (the values stay off the command line).
  keep=(PATH HOME USER LOGNAME SHELL LANG LC_ALL TMPDIR JAVA_HOME ANDROID_HOME
    POCKET_KEYSTORE POCKET_KEYSTORE_PASSWORD POCKET_KEY_ALIAS POCKET_KEY_PASSWORD POCKET_VERSION_CODE)
  (
    for name in $(compgen -e); do
      [[ " ${keep[*]} " == *" $name "* ]] || unset "$name" 2>/dev/null || true
    done
    export CI=1 EXPO_PUBLIC_API_URL="$URL"
    cd "$work/tree"
    pnpm install --frozen-lockfile
    cd apps/mobile
    pnpm exec expo prebuild --platform android --clean
    # arm64 only: every phone this goes on, and a third of the universal size.
    # No daemon: one already running would keep its own environment.
    cd android && ./gradlew --no-daemon assembleRelease -PreactNativeArchitectures=arm64-v8a
  )
  apk="downloads/pocket-$POCKET_VERSION_CODE.apk"
  mkdir -p downloads
  cp "$work/tree/apps/mobile/android/app/build/outputs/apk/release/app-release.apk" "$apk"
else
  [[ -f "$apk" ]] || die "No APK at $apk"
  [[ -n "${POCKET_APK_COMMIT:-}" ]] || die "Set POCKET_APK_COMMIT to the commit $apk was built from."
  commit="$(git rev-parse -q --verify "${POCKET_APK_COMMIT}^{commit}" 2>/dev/null)" ||
    die "Not a commit here: $POCKET_APK_COMMIT"
  if [[ -z "$dry_run" ]]; then
    deployed="$(deployed_commit)"
    git merge-base --is-ancestor "$commit" "$deployed" ||
      die "Production runs ${deployed:0:8}, which doesn't contain ${commit:0:8}: the app must match the API it talks to."
  fi
fi

# What the APK says of itself, read from the file. Whole outputs, then sed on
# them: a pipe closed early would fail the tool under pipefail.
badging="$("$aapt2" dump badging "$apk" 2>/dev/null)" || die "Could not read $apk"
package_line="$(sed -n '/^package: /p' <<<"$badging")"
package="$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" <<<"$package_line")"
version_code="$(sed -n "s/.* versionCode='\([0-9]*\)'.*/\1/p" <<<"$package_line")"
version_name="$(sed -n "s/.* versionName='\([^']*\)'.*/\1/p" <<<"$package_line")"
[[ "$package" == "$PACKAGE" ]] || die "$apk is ${package:-no package}, not $PACKAGE; nothing uploaded."
! grep -q '^application-debuggable' <<<"$badging" || die "$apk is debuggable; nothing uploaded."
[[ "$version_code" =~ ^[1-9][0-9]*$ ]] || die "Could not read the version code of $apk"
[[ "$version_name" =~ ^[0-9A-Za-z._+-]+$ ]] || die "No usable versionName in $apk"
expected_code="$(git rev-list --count "$commit")"
[[ "$version_code" == "$expected_code" ]] ||
  die "$apk has version code $version_code, but ${commit:0:8} is number $expected_code: not that commit's APK; nothing uploaded."

certificates="$("$apksigner" verify --print-certs "$apk" 2>/dev/null)" || certificates=""
signed="$(sed -n 's/^.*certificate SHA-256 digest: //p' <<<"$certificates" | sort -u)"
[[ "$signed" == "$CERT_SHA256" ]] ||
  die "$apk is not signed with Pocket's release key (got ${signed:-no certificate}); nothing uploaded."

# The JavaScript: production's address is in it only when the build was given
# no other one, and the development pages leave a word each (scripts/verify.sh).
unzip -p "$apk" assets/index.android.bundle >"$work/bundle" 2>/dev/null || die "No JavaScript bundle in $apk"
grep -qaF "$URL" "$work/bundle" || die "$apk doesn't talk to $URL; nothing uploaded."
for marker in POCKET_SEED POCKET_SELFTEST POCKET_DEVPAIR POCKET_BENCH exampleWorld stateFromWorld "unwrap another epoch" 01080f161d242b32; do
  ! grep -qaF "$marker" "$work/bundle" || die "$apk holds development-only code ($marker); nothing uploaded."
done

# The release record (Phase 6, in-app update): pocket.apk.json beside the APK,
# served as GET /api/app/release.
sha256="$(shasum -a 256 "$apk" | cut -d' ' -f1)"
size="$(wc -c <"$apk" | tr -d ' ')"
record="$(node -e 'const [code, name, commit, sha256, size] = process.argv.slice(1);
  console.log(JSON.stringify({ versionCode: Number(code), versionName: name, commit, sha256,
    size: Number(size), publishedAt: new Date().toISOString() }))' \
  "$version_code" "$version_name" "$commit" "$sha256" "$size")"

if [[ -n "$dry_run" ]]; then
  echo "Dry run: $apk passes its own checks; production was not asked, nothing uploaded."
  echo "$record"
  exit 0
fi

# Never publish a lower version code than the one phones already know. No
# record yet (404) is fine; a release route that can't be read stops here.
status="$(curl -sS -o "$work/published" -w '%{http_code}' "$RELEASE_URL")" ||
  die "Could not read the published release from $RELEASE_URL; nothing uploaded."
case "$status" in
  200) published="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).versionCode)' "$work/published" 2>/dev/null)" || published="" ;;
  404) published=0 ;;
  *) die "$RELEASE_URL answered $status; nothing uploaded." ;;
esac
[[ "$published" =~ ^[0-9]+$ ]] || die "The published record has no version code ($published); nothing uploaded."
(( version_code >= published )) ||
  die "$apk has version code $version_code, lower than the published $published; nothing uploaded."
echo "Version code $version_code (published: $published)"

echo "Uploading $apk ($(du -h "$apk" | cut -f1), versionCode $version_code) to $HOST:$DIR/downloads"
# Production may have been deployed while this ran.
[[ "$(deployed_commit)" == "$deployed" ]] ||
  die "Production changed since this started (it ran ${deployed:0:8}); nothing uploaded. Run it again."
# One SSH connection (the VPS rate-limits them). Upload beside, check what
# arrived, then rename: a download in progress keeps reading the old file, and
# a cut upload replaces nothing. Both files are whole on the disk before the
# two renames, the record's last, so a reader never sees a record ahead of its
# file (it holds no single quote: the checks above).
ssh "$HOST" "set -e; d='$DIR/downloads'; mkdir -p \"\$d\";
  trap 'rm -f \"\$d/pocket.apk.new\" \"\$d/pocket.apk.json.new\" 2>/dev/null || true' EXIT;
  cat > \"\$d/pocket.apk.new\";
  got=\$(sha256sum < \"\$d/pocket.apk.new\");
  if [ \"\${got%% *}\" != '$sha256' ]; then echo 'The upload arrived incomplete: nothing published.' >&2; exit 1; fi;
  printf '%s\n' '$record' > \"\$d/pocket.apk.json.new\";
  chmod 644 \"\$d/pocket.apk.new\" \"\$d/pocket.apk.json.new\";
  mv \"\$d/pocket.apk.new\" \"\$d/pocket.apk\"; mv \"\$d/pocket.apk.json.new\" \"\$d/pocket.apk.json\"" < "$apk"

echo "Checking $URL/pocket.apk and $URL/api/app/release"
curl -fsSI "$URL/pocket.apk" | grep -iE '^(HTTP|content-length|content-type)'
curl -fsS "$URL/api/app/release"; echo
