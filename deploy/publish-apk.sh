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
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${POCKET_SSH:-pocket-vps}"
DIR="${POCKET_DIR:-/opt/pocket}"
URL=https://pocket.matthieu-mnz.fr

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
  studio_jbr="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  if [[ -z "${JAVA_HOME:-}" && -d "$studio_jbr" ]]; then export JAVA_HOME="$studio_jbr"; fi
  echo "Building the release APK ($(git rev-parse --short HEAD)) for $URL"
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

echo "Uploading $apk ($(du -h "$apk" | cut -f1)) to $HOST:$DIR/downloads"
# One SSH connection (the VPS rate-limits them). Upload beside, then rename: a
# download in progress keeps reading the old file.
ssh "$HOST" "set -e; d='$DIR/downloads'; mkdir -p \"\$d\"; cat > \"\$d/pocket.apk.new\";
  chmod 644 \"\$d/pocket.apk.new\"; mv \"\$d/pocket.apk.new\" \"\$d/pocket.apk\"" < "$apk"

echo "Checking $URL/pocket.apk"
curl -fsSI "$URL/pocket.apk" | grep -iE '^(HTTP|content-length|content-type)'
