#!/bin/sh
# The build hash (local-first design §10, _A build hash per deploy_): the
# SHA-256 of every static file the web serves, by URL path, so anyone can
# check that the files the site sends are the ones this commit built.
#
#   deploy/build-hash.sh <app dir> <version>
#
# <app dir> holds `.next/static` (served at /_next/static) and `public`
# (served at /). POSIX sh: deploy.sh runs it inside the web container
# (busybox), where the served files are. Prints the list; fails if there is
# no `.next/static`, so a deploy never publishes an empty one.
set -eu
app="$1"
version="$2"
[ -d "$app/.next/static" ] || {
  echo "build-hash: no $app/.next/static" >&2
  exit 1
}
if command -v sha256sum >/dev/null 2>&1; then
  sum() { sha256sum "$1" | cut -d' ' -f1; }
else
  sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
fi
echo "# Pocket $version: SHA-256 of every static file the web serves"
cd "$app"
{
  find .next/static -type f | sed 's|^\.next/static|/_next/static|'
  [ -d public ] && find public -type f | sed 's|^public||'
} | LC_ALL=C sort | while IFS= read -r url; do
  case "$url" in
  /_next/static/*) file=".next/static${url#/_next/static}" ;;
  *) file="public$url" ;;
  esac
  echo "$(sum "$file")  $url"
done
