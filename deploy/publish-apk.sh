#!/usr/bin/env bash
# Build the Android release APK against production and publish it at
# https://pocket.matthieu-mnz.fr/pocket.apk. No web redeploy needed: the web
# container serves /opt/pocket/downloads/pocket.apk, mounted read-only.
#
#   ./deploy/publish-apk.sh                  build from this checkout, then upload
#   ./deploy/publish-apk.sh path/to/app.apk  upload an APK you already built
#
# Building refuses a dirty tree, or a HEAD that isn't the commit production
# reports in /api/health's "version": the app must match the API it talks to.
# POCKET_SSH is an SSH host alias from ~/.ssh/config (default: pocket-vps).
# Needs a JDK 17 to 25 (README, Prerequisites): on macOS this script falls back
# to Android Studio's bundled one.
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
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${POCKET_SSH:-pocket-vps}"
DIR="${POCKET_DIR:-/opt/pocket}"
URL=https://pocket.matthieu-mnz.fr
# SHA-256 of the release certificate (CN=Pocket), created 11 December 2026.
CERT_SHA256=759dd0bbf7bd1172c3aceb7f33a819e33bfe0953b1b087138b74b8772d7c95c2

studio_jbr="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
if [[ -z "${JAVA_HOME:-}" && -d "$studio_jbr" ]]; then export JAVA_HOME="$studio_jbr"; fi
apksigner="$(ls -d "${ANDROID_HOME:-$HOME/Library/Android/sdk}"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)"
[[ -x "$apksigner" ]] || { echo "No apksigner under \$ANDROID_HOME/build-tools" >&2; exit 1; }
aapt2="$(dirname "$apksigner")/aapt2"
[[ -x "$aapt2" ]] || { echo "No aapt2 beside $apksigner" >&2; exit 1; }
RELEASE_URL="${POCKET_RELEASE_URL:-$URL/api/app/release}"

apk="${1:-}"
if [[ -z "$apk" ]]; then
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "Working tree is dirty; the APK would not be the deployed commit. Commit or stash first." >&2
    exit 1
  fi
  deployed="$(curl -fsS "$URL/api/health" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).version))')" ||
    { echo "Could not read the deployed version from $URL/api/health" >&2; exit 1; }
  if [[ "$(git rev-parse -q --verify "${deployed}^{commit}" 2>/dev/null)" != "$(git rev-parse HEAD)" ]]; then
    echo "HEAD is $(git rev-parse --short HEAD) but production runs $deployed: check out $deployed (or deploy first)." >&2
    exit 1
  fi
  export POCKET_KEYSTORE="${POCKET_KEYSTORE:-$HOME/.config/pocket/pocket-release.jks}"
  [[ -f "$POCKET_KEYSTORE" ]] || { echo "No release keystore at $POCKET_KEYSTORE" >&2; exit 1; }
  if [[ -z "${POCKET_KEYSTORE_PASSWORD:-}" ]]; then
    POCKET_KEYSTORE_PASSWORD="$(security find-generic-password -a pocket -s pocket-release-keystore -w 2>/dev/null)" ||
      { echo "No POCKET_KEYSTORE_PASSWORD and no Keychain item pocket-release-keystore" >&2; exit 1; }
    export POCKET_KEYSTORE_PASSWORD
  fi
  POCKET_VERSION_CODE="$(git rev-list --count HEAD)"
  export POCKET_VERSION_CODE
  echo "Building the release APK ($(git rev-parse --short HEAD), version code $POCKET_VERSION_CODE) for $URL"
  (
    cd apps/mobile
    # Set in the environment, it wins over apps/mobile/.env (the emulator URL).
    export EXPO_PUBLIC_API_URL="$URL"
    npx expo prebuild --platform android --clean
    # arm64 only: every phone this goes on, and a third of the universal size.
    cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
  )
  apk=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
fi
[[ -f "$apk" ]] || { echo "No APK at $apk" >&2; exit 1; }

# Never publish a lower version code than the one phones already know. No
# record yet (404) is fine; a release route that can't be read stops here.
code="$("$aapt2" dump badging "$apk" 2>/dev/null | sed -n "s/^package: .*versionCode='\([0-9]*\)'.*/\1/p" | head -1)"
[[ -n "$code" ]] || { echo "Could not read the version code of $apk" >&2; exit 1; }
record="$(mktemp)"
trap 'rm -f "$record"' EXIT
status="$(curl -sS -o "$record" -w '%{http_code}' "$RELEASE_URL")" ||
  { echo "Could not read the published release from $RELEASE_URL; nothing uploaded." >&2; exit 1; }
case "$status" in
  200) published="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).versionCode)' "$record" 2>/dev/null)" || published="" ;;
  404) published=0 ;;
  *) echo "$RELEASE_URL answered $status; nothing uploaded." >&2; exit 1 ;;
esac
if ! [[ "$published" =~ ^[0-9]+$ ]]; then
  echo "The published record has no version code ($published); nothing uploaded." >&2
  exit 1
fi
if (( code < published )); then
  echo "$apk has version code $code, lower than the published $published; nothing uploaded." >&2
  exit 1
fi
echo "Version code $code (published: $published)"

signed="$("$apksigner" verify --print-certs "$apk" 2>/dev/null | sed -n 's/^Signer #1 certificate SHA-256 digest: //p; s/^V2 Signer: certificate SHA-256 digest: //p' | head -1)"
if [[ "$signed" != "$CERT_SHA256" ]]; then
  echo "$apk is not signed with Pocket's release key (got ${signed:-no certificate}); nothing uploaded." >&2
  exit 1
fi

echo "Uploading $apk ($(du -h "$apk" | cut -f1)) to $HOST:$DIR/downloads"
# One SSH connection (the VPS rate-limits them). Upload beside, then rename: a
# download in progress keeps reading the old file.
ssh "$HOST" "set -e; d='$DIR/downloads'; mkdir -p \"\$d\"; cat > \"\$d/pocket.apk.new\";
  chmod 644 \"\$d/pocket.apk.new\"; mv \"\$d/pocket.apk.new\" \"\$d/pocket.apk\"" < "$apk"

echo "Checking $URL/pocket.apk"
curl -fsSI "$URL/pocket.apk" | grep -iE '^(HTTP|content-length|content-type)'
