// Where the app's own screens are, from a history entry's URL: what the
// close returns to (close-view) and how the reading pages know they were
// opened from the app (WC6). Nothing else, so a public page that reads it
// (Confidentialité) doesn't load the close's view and @pocket/shared.

/**
 * The app's own screens the close may return to (the (app) routes):
 * Home, Plan, Activity, Comptes, À venir, reports, subscriptions,
 * settings, Découvrir Pocket. Never the sign-in, the setup, a close or a form.
 */
const RETURN_SCREENS = [
  "/plan",
  "/activity",
  "/accounts",
  "/ahead",
  "/reports",
  "/subscriptions",
  "/settings",
  "/decouvrir",
];

/**
 * The app's own screen (RETURN_SCREENS or Home) an entry's URL is on, as a
 * path; null for another site, the sign-in, the setup, a close or no URL.
 * Also how the reading pages know they were opened from the app (WC6).
 */
export function appScreenOf(
  previous: string | null,
  origin: string,
): string | null {
  if (!previous) return null;
  let url: URL;
  try {
    url = new URL(previous);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname;
  const screen =
    path === "/" ||
    RETURN_SCREENS.some((s) => path === s || path.startsWith(`${s}/`));
  return screen ? path : null;
}

type NavigationLike = {
  currentEntry?: { index: number } | null;
  entries?: () => { url: string | null }[];
};

/**
 * The page the close was opened from, by the Navigation API's previous
 * entry (Chromium, Firefox, Safari 26); null where it is missing. Clôture
 * and Point de la semaine both return there (RC22).
 */
export function previousEntryUrl(
  nav: NavigationLike | undefined = (
    globalThis as { navigation?: NavigationLike }
  ).navigation,
): string | null {
  const index = nav?.currentEntry?.index;
  if (!nav?.entries || index === undefined || index < 1) return null;
  return nav.entries()[index - 1]?.url ?? null;
}
