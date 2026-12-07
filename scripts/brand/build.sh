#!/usr/bin/env bash
# Rebuild every brand asset (icons, splash, favicons, fonts, wordmark) from
# scripts/brand/build.py. Needs python3, rsvg-convert and ImageMagick:
#   brew install librsvg imagemagick
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
venv="$here/.venv"
if [[ ! -x "$venv/bin/python" ]]; then
  python3 -m venv "$venv"
fi
"$venv/bin/pip" install --quiet --disable-pip-version-check -r "$here/requirements.txt"
"$venv/bin/python" -I "$here/build.py"
