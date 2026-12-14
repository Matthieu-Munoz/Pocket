// Where the mode's flows leave the phone (sync.md: Routes), with nothing of
// the flow left in the back stack: `router.replace` swaps only the top
// screen, so step 1 stayed under Réglages after step 2's _Désactiver_, and
// back showed it again. Expo Router's `dismissTo` pops to Réglages (or
// replaces when it isn't there); the 'after' screen is a root that replaces
// Home, so the stack is dismissed first.
// Pure (tested in Node): `app-nav.ts` binds expo-router's own.
import { ELSEWHERE_ROUTE } from "./mode";

export type ModeNav = {
  canDismiss(): boolean;
  dismissAll(): void;
  dismissTo(href: string): void;
  replace(href: string): void;
};

const SETTINGS = "/settings";

/** The 'after' screen alone, nothing behind it (back leaves the app). */
export function toElsewhere(nav: ModeNav): void {
  if (nav.canDismiss()) nav.dismissAll();
  nav.replace(ELSEWHERE_ROUTE);
}

/** Step 2's _Désactiver_ done: Réglages for the home, else the 'after' screen. */
export function leaveTurnOff(nav: ModeNav, s: { home: boolean }): void {
  if (s.home) nav.dismissTo(SETTINGS);
  else toElsewhere(nav);
}

/** The upload done: the new words first, the old phone to Home, else Réglages. */
export function leaveUpload(
  nav: ModeNav,
  s: { newWords: boolean; keep: boolean },
): void {
  if (s.newWords) nav.replace("/phrase?first=1");
  else if (s.keep) nav.replace("/");
  else nav.dismissTo(SETTINGS);
}
