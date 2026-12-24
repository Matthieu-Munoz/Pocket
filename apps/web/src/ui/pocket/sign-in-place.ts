// Where the sign-in page leads, with the record that was open. The sign-in
// page's alone (`return-place.ts` is in every page).
import { namesRecords, placeOfLink } from "./address";
import { rememberPlace, type Tab, takePlace } from "./return-place";

const withoutHash = (href: string) => href.split("#")[0];

/**
 * Where to go once signed in: `next`, on the record that was open there, and
 * the search kept for that page. `hash` is the sign-in page's own, which a
 * browser carries over from the page the server sent it from.
 */
export function placeAfterSignIn(
  next: string,
  hash: string,
  tab?: () => Tab,
): string {
  const kept = takePlace(tab);
  const place = placeOfLink(next) ?? { href: next, q: "" };
  if (kept && kept.href.startsWith("/") && withoutHash(kept.href) === next) {
    rememberPlace(() => kept, tab);
    return kept.href;
  }
  const href =
    namesRecords(hash) && !place.href.includes("#")
      ? `${place.href}${hash}`
      : place.href;
  if (place.q) rememberPlace(() => ({ href, q: place.q }), tab);
  return href;
}
