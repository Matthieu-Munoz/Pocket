// Where the sign-in page leads, with the record that was open. The sign-in
// page's alone (`return-place.ts` is in every page).
import { namesRecords, placeOfLink } from "./address";
import { keepPlace, pocketHere, type Tab, takePlace } from "./return-place";

/**
 * Where to go once signed in: `next`, on the record that was open there, and
 * the search kept for that page. `hash` is the sign-in page's own: what the
 * browser carried over from the page the server sent it from, or what a link
 * from before named (`recordsOfLink`). Both only for the Pocket this browser
 * held: another account, or a browser that had signed out, starts on the page
 * alone. `signedIn` reads the Pocket of the account that just signed in; it is
 * asked only when there is something to come back to.
 */
export async function placeAfterSignIn(
  next: string,
  hash: string,
  signedIn: () => Promise<string>,
  tab?: () => Tab,
  items?: () => Tab,
): Promise<string> {
  const here = pocketHere(items);
  const kept = takePlace(tab, items);
  const place =
    kept?.href.split("#")[0] === next
      ? kept
      : namesRecords(hash)
        ? (placeOfLink(next + hash) ?? { href: next + hash, q: "" })
        : { href: next, q: "" };
  if (place.href === next && !place.q) return next;
  if (!here || (await signedIn().catch(() => null)) !== here) return next;
  if (place.q) keepPlace(place, here, tab);
  return place.href;
}
