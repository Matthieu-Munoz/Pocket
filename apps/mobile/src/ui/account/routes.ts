// The root stack's routes by side of the sign-in gate (screens/sign-in.md:
// an Android launch with no session goes to the sign-in screen). Expo Router
// guards only the screens declared inside `Stack.Protected`; any other file
// under `src/app` is added unguarded, so every route is named here and
// `routes.test.ts` checks the list against the folder.

/** Every screen of the app: behind the gate while nobody has signed in. */
export const SIGNED_IN_ROUTES = [
  "(tabs)",
  "add",
  "settings",
  "check-in",
  "close/[month]",
  "after-close/[month]",
  "activity/history",
  "setup/[step]",
  // The first run's tour, and every feature with its place (from Réglages).
  "tour",
  "decouvrir",
  "transaction/[id]",
  "line/[id]",
  "loans/[id]",
  "subscriptions",
  "reports",
  "kit",
  "accounts/new",
  "accounts/archived",
  "accounts/[id]/index",
  "accounts/[id]/edit",
  "pots/new",
  "pots/[id]/index",
  "pots/[id]/edit",
  "plan/archived",
  "plan/groups",
  "plan/group/[id]",
  "plan/line/[id]",
  "plan/instalment/new",
  "plan/set-aside/new",
  // A dev door, behind the gate: it writes the signed-in phone's budget (the
  // example world into the local store); a release build holds no such
  // page and redirects home (dev/pages.ts).
  "dev/seed-local",
  // The keys (keys-ux): the first run, the owner's migration (it reads the
  // signed-in owner's legacy data), the 12 words, adding this phone or
  // another device, Appareils, and the dev pairing door (it hands the key
  // over: behind the gate too; a release build holds no such page).
  "first-run",
  "migration",
  "phrase/index",
  "phrase/verify",
  "pair/index",
  "pair/words",
  "pair/scan",
  "devices",
  "dev/pair",
  // The backup's restore (device-safety): it registers this phone with the
  // signed-in account and opens that account's Pocket, so behind the gate.
  "restore",
  // Cloud Sync on and off, and the data home (local-only): the steps of
  // turning it off, the upload turning it on, and the screen in place of the
  // app on a phone that isn't the home.
  "sync/off/[step]",
  "sync/upload",
  "sync/elsewhere",
  // A phone removed from the Pocket (devices.md § This phone revoked): its
  // session is gone but its budget stays until it signs out, so behind the
  // gate as an expired session is.
  "revoked",
] as const;

/**
 * Outside the gate: the sign-in screen, and the dev doors, whose pages a
 * release build doesn't hold (dev/pages.ts: the route redirects home): the
 * crypto self-test (no data) and the store
 * bench (its own databases and SecureStore items, and its own dev sign-in,
 * never the app's budget or session; the emulator's bench release build
 * opens it with `EXPO_PUBLIC_POCKET_BENCH=1`).
 */
export const OPEN_ROUTES = [
  "sign-in",
  "dev/crypto-selftest",
  "dev/store-bench",
] as const;
