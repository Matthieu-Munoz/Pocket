// Incoming deep links (expo-router § Customizing links). A link only opens a
// screen, and only one of these (S9, Phase 7 security pass: any app on the
// phone can send a `pocket://` link, and `sync/upload` or `migration` would
// write on open):
// - the root (`pocket://`): Home;
// - the quick-add shortcut's `pocket://ajouter` (R25, patterns § Quick-add
//   shortcut): the `/add` route, on its type, or with a text shared to
//   Pocket (`plugins/incoming-intents`), which nothing saves by itself;
// - the reminders' `pocket://point`, the weekly check-in, and
//   `pocket://cloture`, the close of the earliest past month not closed, or
//   setup while it isn't finished (patterns § Tapping a notification);
// - `pocket://rappels`, Android's notification settings: Réglages, which
//   opens on _Rappels_ (settings.md);
// - a pairing code read by any scanner (owner round 4): Home, the code kept
//   in memory (`keys/pending-code.ts`) for `PendingPairing`, which asks; the
//   returned path holds nothing of it, so neither does the navigation state;
// - the dev doors, in the builds that hold their pages (dev/pages.ts).
// Every other link opens Home. `ui/account/native-intent.test.ts` checks
// each route of the root stack.
import { isPairingLink, isStaleCode, pendingCode } from "@/keys/pending-code";
import { currentLinkContext } from "@/notifications/link-context";
import { reminderLinkOf, reminderPath } from "@/notifications/links";
import { addIntentPath, isAddLink } from "@/ui/add/deep-link";

const HOME = "/";

/** The link's path with no scheme, query or slashes around it, lower case. */
function pathOf(url: string): string {
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  return (rest.split(/[?#]/)[0] ?? "")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}

/** The link's query, `?` included, or "". */
function queryOf(url: string): string {
  const at = url.indexOf("?");
  return at < 0 ? "" : (url.slice(at).split("#")[0] ?? "");
}

/** A development build (Babel inlines `__DEV__`, false in a release bundle). */
function devBuild(): boolean {
  return typeof __DEV__ !== "undefined" && __DEV__;
}

/** The emulator's bench release build (dev/pages.ts § storeBenchPage). */
function benchBuild(): boolean {
  return process.env.EXPO_PUBLIC_POCKET_BENCH === "1";
}

/** The dev doors this build holds, by path. */
function devDoorOpen(path: string): boolean {
  if (path === "dev/store-bench") return devBuild() || benchBuild();
  return (
    devBuild() &&
    (path === "kit" ||
      path === "dev/crypto-selftest" ||
      path === "dev/pair" ||
      path === "dev/seed-local")
  );
}

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | Promise<string> {
  try {
    if (isPairingLink(path)) {
      // Android hands the launch's link again when it brings Pocket back
      // days later: a code that old asks nothing.
      if (!(initial && isStaleCode(path))) pendingCode.put(path);
      return HOME;
    }
    // A development client's own link (home-ready.ts § opensOnHome).
    if (
      devBuild() &&
      /^exp\+[a-z0-9-]+:\/\/expo-development-client\b/i.test(path)
    )
      return path;
    const link = reminderLinkOf(path);
    if (link && pathOf(path) === link) {
      // Only these wait for the phone's data; the shortcut never does.
      return currentLinkContext()
        .then((ctx) => reminderPath(link, ctx))
        .catch(() => HOME);
    }
    if (isAddLink(path) && pathOf(path) === "ajouter")
      return addIntentPath(path);
    const route = pathOf(path);
    if (route !== "" && devDoorOpen(route)) return `/${route}${queryOf(path)}`;
    return HOME;
  } catch {
    return HOME;
  }
}
