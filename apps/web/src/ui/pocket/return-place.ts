// The page a sign-in comes back to, with the record open on it and its
// search. `next` names the page only: the rest waits in this tab, with the
// Pocket it is of, and only that Pocket's account finds it again. Signing out
// forgets it, in every tab.
import { holdsRecord, type Place, placeOfLink } from "./address";
import {
  attempt,
  disownEntries,
  HERE,
  localItems,
  ours,
  placesOwner,
  pocketHere,
  startEntries,
  type Tab,
  writeEntry,
} from "./entry";

const KEY = "pocket.return";
const session = (): Tab => window.sessionStorage;

/** Before the sign-in page takes the screen. */
export function rememberPlace(
  place: () => Place,
  tab = session,
  items = localItems,
): void {
  const owner = placesOwner();
  if (owner === null || owner !== pocketHere(items)) return;
  keepPlace(place(), owner, tab);
}

/** `known`: the account signed in was read, and the place is its own. */
export function keepPlace(
  place: Place,
  of: string,
  tab = session,
  known = false,
): void {
  attempt(() => tab().setItem(KEY, JSON.stringify({ ...place, of, known })));
}

export function dropPlace(tab = session): void {
  attempt(() => tab().removeItem(KEY));
}

/** The place kept; another Pocket's is forgotten instead. */
export function keptPlace(
  tab = session,
  items = localItems,
): (Place & { known: boolean }) | null {
  const kept = attempt(() => tab().getItem(KEY));
  if (kept === null) return null;
  const { href, q, of, known } = attempt(() => JSON.parse(kept)) ?? {};
  if (of && of === pocketHere(items)) return { href, q, known };
  dropPlace(tab);
  return null;
}

/** This browser signs out: nothing is kept, and no tab keeps anything more. */
export function forgetPlaces(tab = session, items = localItems): void {
  disownEntries();
  dropPlace(tab);
  // The other tabs hear it (`followSignOut`).
  attempt(() => items().removeItem(HERE));
}

/** Another tab signed out, or in to another Pocket. */
export function followSignOut(): void {
  window.addEventListener("storage", ({ key }) => {
    if (key !== HERE && key !== null) return;
    const [here, owner] = [pocketHere(), placesOwner()];
    if (here === null || (owner !== null && owner !== here)) disownEntries();
    keptPlace();
  });
}

function howLoaded(): Parameters<typeof startEntries>[0] {
  const [came] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  if (window.history.state !== null || came?.type === "back_forward")
    return "back";
  return came?.redirectCount && holdsRecord(window.location.hash)
    ? "signIn"
    : "link";
}

/**
 * As a page loads, before anything reads its address: a link kept from before
 * takes today's form, and the search kept for this page goes in its history
 * entry, once the sign-in has read whose it is.
 */
export function settleAddress(): void {
  const kept = keptPlace();
  const { pathname, search, hash } = window.location;
  const here = pathname + search + hash;
  const cameBack = kept?.known && kept.href === here;
  startEntries(cameBack ? "signIn" : howLoaded());
  if (pathname === "/connexion") return;
  dropPlace();
  const place = placeOfLink(here);
  if (!place) {
    if (cameBack && kept.q) writeEntry(kept, { keep: true });
    return;
  }
  // Come back to by another account: the page alone.
  if (!ours()) {
    place.href = place.href.split("#")[0] as string;
    place.q = "";
  }
  // Another page answers it now.
  if (place.href.split(/[?#]/)[0] !== pathname) {
    window.history.replaceState(null, "", place.href);
    window.location.reload();
  } else writeEntry(place, { keep: true });
}
