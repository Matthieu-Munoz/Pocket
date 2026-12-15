#!/bin/sh
# The build hash (local-first design §10, _A build hash per deploy_): the
# SHA-256 of every static file the web serves, by URL path, so anyone can
# check that the files the site sends are the ones this commit built.
#
#   deploy/build-hash.sh <app dir> <version>
#
# <app dir> holds `.next/static` (served at /_next/static), `public`
# (served at /) and the app-route icons' prerendered bodies
# (`.next/server/app/*.body`, served at /favicon.ico, /icon.svg…). POSIX
# sh: deploy.sh runs it inside the web container (busybox), where the
# served files are. Prints the list; fails if there is
# no `.next/static` or on a file it can't read, so a deploy never publishes
# an empty or a wrong one.
set -eu
app="$1"
version="$2"
[ -d "$app/.next/static" ] || {
  echo "build-hash: no $app/.next/static" >&2
  exit 1
}
# A file it can't read fails the run (set -e): never an empty hash printed.
if command -v sha256sum >/dev/null 2>&1; then
  sum() {
    out=$(sha256sum "$1") || return 1
    echo "${out%% *}"
  }
else
  sum() {
    out=$(shasum -a 256 "$1") || return 1
    echo "${out%% *}"
  }
fi
cd "$app"
# The URL paths, sorted, in a file: the loop below runs in this shell (not on
# a pipe's right, where a failure would be lost).
list=$(mktemp)
trap 'rm -f "$list"' EXIT
{
  find .next/static -type f | sed 's|^\.next/static|/_next/static|'
  if [ -d public ]; then find public -type f | sed 's|^public||'; fi
  # The app-route icons (app/favicon.ico, icon.svg, apple-icon.png): served
  # at the root from their prerendered bodies.
  if [ -d .next/server/app ]; then
    find .next/server/app -maxdepth 1 -type f -name '*.body' |
      sed 's|^\.next/server/app\(/.*\)\.body$|\1|'
  fi
} >"$list"
LC_ALL=C sort -o "$list" "$list"
echo "# Pocket $version: SHA-256 of every static file the web serves"
while IFS= read -r url; do
  case "$url" in
  /_next/static/*) file=".next/static${url#/_next/static}" ;;
  *)
    if [ -f ".next/server/app$url.body" ]; then
      file=".next/server/app$url.body"
    else
      file="public$url"
    fi
    ;;
  esac
  hash=$(sum "$file")
  echo "$hash  $url"
done <"$list"
