// Where the sign-in page leads, with the record that was open. The sign-in
// page's alone (`return-place.ts` is in every page).
import { holdsRecord, namesRecords, placeOfLink } from "./address";
import { pocketHere, type Tab } from "./entry";
import { dropPlace, keepPlace, keptPlace } from "./return-place";

/** How long the sign-in waits to know whose budget it opens. */
const WAIT_MS = 4000;

/** `work`'s answer, or null when it fails or takes too long. */
function soon(work: () => Promise<string>): Promise<string | null> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(null), WAIT_MS);
    work().then(resolve, () => resolve(null));
  });
}

/**
 * Where to go once signed in: `next`, on the record that was open there, and
 * the search kept for that page. `hash` is the sign-in page's own: what the
 * browser carried over from the page the server sent it from, or what a link
 * from before named (`recordsOfLink`). Both only for the Pocket this browser
 * held: another account, or a browser that had signed out, starts on the page
 * alone. A fragment that names no record (`#appareils`) is the page's own part.
 * `signedIn` reads the Pocket of the account that just signed in; it is asked
 * only when there is something to come back to. Until it answers the place
 * stays kept.
 */
export async function placeAfterSignIn(
  next: string,
  hash: string,
  signedIn: () => Promise<string>,
  tab?: () => Tab,
  items?: () => Tab,
): Promise<string> {
  const here = pocketHere(items);
  const kept = keptPlace(tab, items);
  const page =
    /^#[\w-]+$/.test(hash) && !holdsRecord(hash) ? next + hash : next;
  // The fragment is of the address opened last.
  const place = holdsRecord(hash)
    ? (namesRecords(hash) && placeOfLink(next + hash)) || {
        href: next + hash,
        q: "",
      }
    : kept?.href.split("#")[0] === next
      ? kept
      : null;
  if (place && here) {
    const pocket = await soon(signedIn);
    if (pocket === null) return page;
    if (pocket === here) {
      if (place.q) keepPlace(place, here, tab);
      else dropPlace(tab);
      return place.href;
    }
  }
  dropPlace(tab);
  return page;
}
