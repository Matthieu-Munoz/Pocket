# Gestures that must change nothing

`run.ts` plays scrolls, diagonal drags, a short flick and a tap on a moving list on Accueil, Activité, Plan, Comptes, setup's step 5 and the _Choisir un mois_ sheet, over `adb`. After each gesture the phone's store must hold the same records with the same last clock, and the same screen must be open. It prints one line per gesture and exits 1 when one changed something, 2 when it can't run.

```bash
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/gestures/run.ts \
  [--serial emulator-5554] [--only Activité,Comptes] [--skip "Premiers pas"]
```

Take the emulator lock first (`mkdir /private/tmp/pocket-emulator.lock`) and remove it after. Local test data only: before the fix this script protects, a flick deleted an expense.

## The build

The store is read with `run-as`, which needs a debuggable app. Build a release (Hermes, no Metro) whose manifest alone says so; `BuildConfig.DEBUG` stays false, so it behaves as the published one. Never publish it.

```bash
cd apps/mobile && npx expo prebuild --platform android --clean
mkdir -p android/app/src/release && cat > android/app/src/release/AndroidManifest.xml <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <application android:debuggable="true" tools:ignore="HardcodedDebugMode" tools:replace="android:debuggable" />
</manifest>
XML
cd android && ./gradlew assembleRelease -x lintVitalRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

Point `EXPO_PUBLIC_API_URL` (`apps/mobile/.env`) at a port nothing listens on: a sync from another device would change the store and fail the gesture it lands on.

## The data

- **The tabs and the sheet:** a budget with more than a screen of expenses in Activité, and better with a transfer to make on Comptes.
- **Setup's step 5** (`Premiers pas`): the phone's setup left at step 5, which `pocket://cloture` then opens. On a phone whose setup is finished, `--skip "Premiers pas"`, or build with `stepGuard` (`ui/setup/route.ts`) letting a finished setup through and `reminderPath` (`notifications/links.ts`) sending `cloture` to `/setup/lines`, without committing either.
- **An empty phone:** a dev build signed in on a local server takes the example world from `pocket://dev/seed-local`, which is enough. Installing the build above over it (`adb install -r`, same debug key) keeps the data. A release refuses plain HTTP, so it then stays offline, as the run wants.
