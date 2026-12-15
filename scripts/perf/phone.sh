#!/usr/bin/env bash
# perf:phone (Phase 7, Task F2): the phone's figures on a release build made
# with EXPO_PUBLIC_POCKET_BENCH=1 (the bench page, never in a published APK).
# Take the emulator lock first (mkdir /private/tmp/pocket-emulator.lock).
#
#   scripts/perf/phone.sh <apk> [runs]
#
# 1. The app's cold start to its first frame (`am start -W`, TotalTime), and
#    its memory once open (`dumpsys meminfo`, TOTAL PSS).
# 2. The store bench: 10 000 records seeded, then the cold open with the
#    snapshot and without it (journal replay), `POCKET_COLD` from logcat,
#    and `profile`: where an open's time goes (key, meta, derive, read,
#    decrypt, utf8, json, store open); then the shared views timed on the
#    phone's engine over those records (`pocket://dev/store-bench?mode=views`).
# 3. When the app opens on its dock (signed in, a budget): tab switches
#    (Accueil → Activité → Plan → Comptes, 5 rounds) and a fling down
#    Activity, `dumpsys gfxinfo` frames and janky frames over each
#    (`TABS_ONLY=1`: this part alone).
# One `F2 …` line per figure; everything to $OUT (default
# /private/tmp/pocket-perf/phone.log).
set -euo pipefail
apk=${1:?usage: phone.sh <apk> [runs]}
runs=${2:-5}
pkg=fr.matthieumnz.pocket
adb=${ADB:-adb}
out=${OUT:-/private/tmp/pocket-perf/phone.log}
mkdir -p "$(dirname "$out")"
: >"$out"

say() { echo "$*" | tee -a "$out"; }
median() { sort -n | awk '{a[NR]=$1} END {print a[int((NR+1)/2)]}'; }

say "F2 device $($adb shell getprop ro.product.model | tr -d '\r') api $($adb shell getprop ro.build.version.sdk | tr -d '\r') load $(uptime | sed 's/.*load averages*: //')"
$adb install -r "$apk" >/dev/null
say "F2 apk $(basename "$apk") $(du -h "$apk" | cut -f1)"

if [ "${TABS_ONLY:-}" != 1 ]; then
# 1. Cold start of the app itself, to its first frame.
starts=()
for _ in $(seq "$runs"); do
  $adb shell am force-stop "$pkg"
  sleep 2
  t=$($adb shell am start -S -W -n "$pkg/.MainActivity" | tr -d '\r' | awk -F': ' '/TotalTime/ {print $2}')
  # No TotalTime (the launch wasn't timed): the run doesn't count.
  [ -n "$t" ] && [ "$t" != 0 ] && starts+=("$t")
  sleep 4
done
say "F2 app-cold-start-ms median $(printf '%s\n' "${starts[@]}" | median) runs ${starts[*]}"
sleep 5
pss=$($adb shell dumpsys meminfo "$pkg" | tr -d '\r' | awk '/TOTAL PSS:/ {print $3; exit} /^ *TOTAL / {print $2; exit}')
say "F2 app-memory-pss-kB $pss"

# 2. The store bench.
bench() {
  $adb logcat -c
  $adb shell am force-stop "$pkg"
  sleep 1
  # Quoted for the device's shell: the URI holds `&`.
  $adb shell "am start -a android.intent.action.VIEW -d 'pocket://dev/store-bench?$1' $pkg" >/dev/null
  for _ in $(seq 240); do
    if $adb logcat -d -s ReactNativeJS:I | grep -q "POCKET_BENCH \(done\|error\)"; then break; fi
    sleep 0.5
  done
  $adb logcat -d -s ReactNativeJS:I | grep -o "POCKET_[A-Z]* .*" | tee -a "$out"
}

bench "mode=seed&n=10000" >/dev/null
# The first open after the seed has no snapshot yet; it writes one.
bench "mode=cold&snapshot=1" >/dev/null
for snap in 1 0; do
  cold=()
  for _ in $(seq "$runs"); do
    # Each snapshot=0 run drops the snapshot and writes it again on its way
    # out; each snapshot=1 run opens the one the last run wrote.
    # The app's own launch logs a POCKET_COLD first (its store); the
    # bench's is the last.
    ms=$(bench "mode=cold&snapshot=$snap" | awk '/POCKET_COLD/ {v=$2} END {print v}')
    cold+=("$ms")
  done
  say "F2 store-cold-ms snapshot=$snap median $(printf '%s\n' "${cold[@]}" | median) runs ${cold[*]}"
done
bench "mode=cold&snapshot=1" >/dev/null
bench "mode=profile" | grep profile | sed 's/^/F2 /' | tee -a "$out" >/dev/null
# The shared views on the phone's engine, over the bench's 10 000 records.
bench "mode=views&runs=5" | grep "views" | sed 's/^/F2 /' | tee -a "$out" >/dev/null
fi

# 3. Tab switches and Activity's scroll, on the app's own budget.
tap_label() {
  $adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  local b
  b=$($adb shell cat /sdcard/ui.xml | tr -d '\r' | grep -o "content-desc=\"$1[^\"]*\"[^>]*bounds=\"[^\"]*\"" | head -1 | grep -o 'bounds="[^"]*"' | tr -cd '0-9,[]' | tr '[]' ' ' | awk '{split($1,a,","); split($2,c,","); print int((a[1]+c[1])/2), int((a[2]+c[2])/2)}')
  [ -n "$b" ] || return 1
  # shellcheck disable=SC2086
  $adb shell input tap $b
}
gfx() {
  $adb shell dumpsys gfxinfo "$pkg" | tr -d '\r' | awk -F': ' '/Total frames rendered/ {t=$2} /Janky frames:/ {j=$2} /90th percentile/ {p90=$2} /99th percentile/ {p99=$2} END {printf "frames %s janky %s p90 %s p99 %s", t, j, p90, p99}'
}
$adb shell am force-stop "$pkg"
$adb shell am start -W -n "$pkg/.MainActivity" >/dev/null
sleep 6
# A budget whose setup isn't done opens on Premiers pas: closed, Home and
# its dock come up.
tap_label "Activité" >/dev/null 2>&1 || { tap_label "Fermer" || true; sleep 3; }
if tap_label "Accueil"; then
  sleep 2
  $adb shell dumpsys gfxinfo "$pkg" reset >/dev/null
  for _ in $(seq 5); do
    for tab in Activité Plan Comptes Accueil; do
      tap_label "$tab" || true
      sleep 1.5
    done
  done
  say "F2 tab-switches 20 $(gfx)"
  tap_label "Activité" || true
  sleep 2
  $adb shell dumpsys gfxinfo "$pkg" reset >/dev/null
  for _ in $(seq 6); do
    $adb shell input swipe 540 1800 540 500 120
    sleep 0.8
  done
  say "F2 activity-fling 6 $(gfx)"
  pss=$($adb shell dumpsys meminfo "$pkg" | tr -d '\r' | awk '/TOTAL PSS:/ {print $3; exit} /^ *TOTAL / {print $2; exit}')
  say "F2 app-memory-after-tabs-pss-kB $pss"
else
  say "F2 tab-switches skipped: the app didn't open on its dock (not signed in?)"
fi
say "F2 done"
