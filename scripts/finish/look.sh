#!/usr/bin/env bash
# The finish round's first-look sets (AUDIT/finish/matrix.md): each capture
# cut and downscaled so a critic sees a screen for a few hundred tokens.
# Web phone pages are cut into 844 px frames, each about 800 px tall; desktop
# pages are 1200 px wide; Android frames are 800 px tall.
#   scripts/finish/look.sh <tag>   → /private/tmp/pocket-shots/finish-<tag>/look/<group>/
set -euo pipefail
TAG="${1:-before}"
ROOT="/private/tmp/pocket-shots/finish-$TAG"
OUT="$ROOT/look"
rm -rf "$OUT"
group() {
  case "$1" in
    home*|add*) echo g1-home ;;
    account*|pot*|loan*) echo g2-comptes ;;
    plan*|subscriptions*) echo g3-plan ;;
    activity*|ahead*) echo g4-activite-avenir ;;
    *) echo g5-other ;;
  esac
}
for f in "$ROOT"/*.png; do
  base="$(basename "$f" .png)"            # set-slug-width-scheme
  rest="${base#*-}"; slug="${rest%-*-*}"
  g="$(group "$slug")"; mkdir -p "$OUT/$g"
  w="$(sips -g pixelWidth "$f" | awk '/pixelWidth/{print $2}')"
  if [[ "$w" -le 800 ]]; then
    # 390 px at 2×: frames of 844 CSS px.
    # A remainder under 200 px joins the frame before it.
    h="$(sips -g pixelHeight "$f" | awk '/pixelHeight/{print $2}')"
    n=$(( (h + 1688 - 200) / 1688 )); (( n < 1 )) && n=1
    for ((i = 0; i < n; i++)); do
      y=$(( i * 1688 )); ch=1688; (( i == n - 1 )) && ch=$(( h - y ))
      magick "$f" -crop "780x${ch}+0+${y}" +repage -resize x800 -quality 82 "$OUT/$g/web-$base-$i.jpg"
    done
  else
    magick "$f" -resize 1200x -quality 82 "$OUT/$g/web-$base.jpg"
  fi
done
for f in "$ROOT"/android/*.png; do
  base="$(basename "$f" .png)"
  rest="${base#*-}"; slug="${rest%-*-*}"
  g="$(group "$slug")"; mkdir -p "$OUT/$g"
  magick "$f" -resize x800 -quality 82 "$OUT/$g/android-$base.jpg"
done
for g in "$OUT"/*/; do echo "$(basename "$g"): $(ls "$g" | wc -l | tr -d ' ') images"; done
