// Where the sign-in page leads, with the record that was open. The sign-in
// page's alone (`return-place.ts` is in every page).
import { namesRecords, placeOfLink } from "./address";
import { keepPlace, pocketHere, type Tab, takePlace } from "./return-place";

const withoutHash = (href: string) => href.split("#")[0] as string;

/**
 * Where to go once signed in: `next`, on the record that was open there, and
 * the search kept for that page. `hash` is the sign-in page's own, which a
 * browser carries over from the page the server sent it from. Both only for
 * the Pocket this browser held: another account, or a browser that had signed
 * out, starts on the page alone. `signedIn` reads the Pocket of the account
 * that just signed in; it is asked only when there is something to come back to.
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
  let place = placeOfLink(next) ?? { href: next, q: "" };
  const plain = namesRecords(place.href) ? withoutHash(place.href) : place.href;
  if (kept?.href.startsWith("/") && withoutHash(kept.href) === next)
    place = kept;
  else if (namesRecords(hash) && !place.href.includes("#"))
    place = { ...place, href: `${place.href}${hash}` };
  if (place.href === plain && !place.q) return plain;
  if (!here || (await signedIn().catch(() => null)) !== here) return plain;
  if (place.q) keepPlace(place, here, tab);
  return place.href;
}
