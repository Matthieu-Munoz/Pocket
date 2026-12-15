// The splash's hand-over to Home (rebrand plan Task O7 Step 5, Phase 3):
// when the app opens on Home, the animated splash waits for Home's first
// figures (`ready`) and flies into the hero card (`awaitTarget`, the hero
// registers itself with `useSplashTarget`). Startup is never held back past
// `HOME_READY_CAP_MS`.
import { isPairingLink } from "@/keys/pending-code";
import { sessionStore } from "../session-store";

/** Home has shown its first figures (or a state with none: empty, error). */
export const homeReady = sessionStore(false);

/** The longest the splash waits for Home's first figures. */
export const HOME_READY_CAP_MS = 6000;

export function splashGate(i: {
  mode: "animate" | "still" | "skip";
  /** The first screen is Home (not a deep link). */
  homeFirst: boolean;
  homeReady: boolean;
  /** The dev hold (EXPO_PUBLIC_SLOW_SPLASH). */
  held: boolean;
  timedOut: boolean;
}): { ready: boolean; awaitTarget: boolean } {
  if (!i.homeFirst) return { ready: !i.held, awaitTarget: false };
  return {
    ready: !i.held && (i.homeReady || i.timedOut),
    awaitTarget: i.mode === "animate",
  };
}

/**
 * Whether a launch opens on Home: no link, or a link with no path
 * (`pocket://`), or a pairing code, which asks over Home. A development client's own link counts as Home too.
 */
export function opensOnHome(url: string | null): boolean {
  if (url === null) return true;
  if (isPairingLink(url)) return true;
  if (/expo-development-client/.test(url)) return true;
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const path = (rest.split(/[?#]/)[0] ?? "").replace(/^\/+/, "");
  return path === "";
}
