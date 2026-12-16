This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
pnpm lint                   # lint (Biome, from the repo root; not expo lint)
pnpm --filter @pocket/mobile typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a native build: `npx expo run:android` locally (Pocket is Android only; there is no EAS development profile or dev client).
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
- `apps/mobile/.env` wins over the shell: SDK 58's dev bundle spreads `.env` over `process.env`, so `EXPO_PUBLIC_API_URL=… npx expo start` still talks to the server `.env` names. Run the server on the port in `.env`, or edit the worktree's `.env`, then check that the first `GET /api/bootstrap` shows up in that server's log.
- Android 17 (API 37, emulator-5554) and a debug build: React Native's debug manifest declares `ACCESS_LOCAL_NETWORK`, and declaring it makes Android drop the app's traffic to `10.0.2.2` until the permission is held (loopback through `adb reverse` is exempt). Denied, Metro on `10.0.2.2:8081` fails to load and every API call hangs with no request reaching the server (the dev sign-in stayed on _opération en cours_). Grant it after each install or `pm clear`: `adb shell pm grant fr.matthieumnz.pocket android.permission.ACCESS_LOCAL_NETWORK`. Release builds don't declare it.

## Pocket motion requirement

For every Pocket UI task or review, follow [pocket-motion](../../.agents/skills/pocket-motion/SKILL.md) before edits and [pocket-motion-authoring](../../.agents/skills/pocket-motion-authoring/SKILL.md) for missing or changed interactions. Run `graphify query` before source exploration. Identify approved IDs, inspect the offline previews and check both platform owners, including native or still cases. Preserve resting UI, outcomes, reduced motion and accessibility.

Follow the [review protocol](../../docs/design/motion/references/review.md). Run `pnpm motion:impact --base <base>`, record affected files, then `pnpm motion:check` and `pnpm motion:test`. Include a Motion report with IDs, decisions, checks, visual and device evidence and outstanding gaps. Treat missing decisions, unapproved designs or unsupported verification claims as important findings. For a lane outside UI scope report “No Pocket UI changes”.
