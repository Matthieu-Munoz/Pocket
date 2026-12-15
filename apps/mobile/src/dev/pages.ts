// The development pages behind `pocket://dev/…` (local-first Global
// Constraints: absent from release builds). Each route file in app/dev is a
// shell that asks here for its page and redirects home on null.
//
// A page is required only behind its build-time guard. In a release bundle
// Babel inlines `__DEV__` (false) and `process.env.EXPO_PUBLIC_POCKET_BENCH`
// (unset unless the emulator's bench build sets it), Metro folds the
// condition and drops the dead `require` before it collects the bundle's
// modules: neither the page nor what it imports (the example world,
// `state-from-world`, the store bench, the self-test) is in that bundle. A
// static `import` would keep them all, used or not: Metro bundles every
// module a file imports. So the guard stays written out in each function,
// where the folding sees it; `scripts/verify.sh` greps the exported bundle.
import type { ComponentType } from "react";

/** `pocket://dev/crypto-selftest`: the crypto vectors on this phone's provider. */
export function cryptoSelfTestPage(): ComponentType | null {
  return __DEV__
    ? (
        require("@/crypto/SelfTestScreen") as typeof import("@/crypto/SelfTestScreen")
      ).SelfTestScreen
    : null;
}

/** `pocket://dev/pair?payload=…`: a pairing code approved as if scanned. */
export function devPairPage(): ComponentType | null {
  return __DEV__
    ? (
        require("@/keys/screens/DevPairScreen") as typeof import("@/keys/screens/DevPairScreen")
      ).DevPairScreen
    : null;
}

/** `pocket://dev/seed-local`: the example world into the local store. */
export function seedLocalPage(): ComponentType | null {
  return __DEV__
    ? (require("@/ui/plan/DevSeed") as typeof import("@/ui/plan/DevSeed"))
        .DevSeed
    : null;
}

/**
 * `pocket://dev/store-bench`: dev builds, and the release build made for the
 * emulator with `EXPO_PUBLIC_POCKET_BENCH=1` (cold start timed on release
 * code; the published APK never sets it).
 */
export function storeBenchPage(): ComponentType | null {
  return __DEV__ || process.env.EXPO_PUBLIC_POCKET_BENCH === "1"
    ? (require("@/ui/sync/StoreBench") as typeof import("@/ui/sync/StoreBench"))
        .StoreBench
    : null;
}

/**
 * `pocket://dev/store-bench?mode=views`: the shared views timed on this phone's engine
 * over the store bench's records (Phase 7, F2); as the store bench, dev
 * builds and the emulator's bench release build only.
 */
export function viewsBenchPage(): ComponentType | null {
  return __DEV__ || process.env.EXPO_PUBLIC_POCKET_BENCH === "1"
    ? (require("@/dev/ViewsBench") as typeof import("@/dev/ViewsBench"))
        .ViewsBench
    : null;
}
