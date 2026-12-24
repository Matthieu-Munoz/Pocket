// The page a sign-in comes back to, with the record open on it and its
// search. `next` names the page only: the rest waits in this tab, with the
// Pocket it is of, and only that Pocket's account finds it again. Signing out
// forgets it, in every tab.
import { OWNER_STATE, type Place, placeOfLink, SEARCH_STATE } from "./address";

const KEY = "pocket.return";
/** The gate's note of the Pocket this browser is signed in to (`@/keys/this-browser`). */
const HERE = "pocket.keys.here";
export type Tab = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const session = (): Tab => window.sessionStorage;
const local = (): Tab => window.localStorage;

/** Storage may be refused: the page then opens on its list. */
function attempt<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

/** The Pocket this tab shows; null until its page is through the gate, and once signed out. */
let owner: string | null = null;
export const placesOwner = () => owner;
export function ownPlaces(pocketId: string | null): void {
  owner = pocketId;
}

/** The Pocket this browser is signed in to, or was when its session ended; null once signed out. */
export function pocketHere(items = local): string | null {
  return attempt(() => {
    const id: unknown = JSON.parse(items().getItem(HERE) ?? "null")?.pocketId;
    return typeof id === "string" ? id : null;
  });
}

/** Before the sign-in page takes the screen. */
export function rememberPlace(
  place: () => Place,
  tab = session,
  items = local,
): void {
  if (owner === null || owner !== pocketHere(items)) return;
  keepPlace(place(), owner, tab);
}

export function keepPlace(place: Place, of: string, tab = session): void {
  attempt(() => tab().setItem(KEY, JSON.stringify({ ...place, of })));
}

/** The place kept, once: it is forgotten as it is read. Null for another Pocket's. */
export function takePlace(tab = session, items = local): Place | null {
  return attempt(() => {
    const kept = tab().getItem(KEY);
    if (kept === null) return null;
    tab().removeItem(KEY);
    const { href, q, of } = JSON.parse(kept);
    return typeof href === "string" &&
      typeof q === "string" &&
      typeof of === "string" &&
      of === pocketHere(items)
      ? { href, q }
      : null;
  });
}

/** This browser signs out: nothing is kept, and no tab keeps anything more. */
export function forgetPlaces(tab = session, items = local): void {
  owner = null;
  attempt(() => tab().removeItem(KEY));
  // The other tabs hear it (`followSignOut`).
  attempt(() => items().removeItem(HERE));
}

/** Another tab signed out, or in to another Pocket. */
export function followSignOut(win: Window = window): void {
  win.addEventListener("storage", ({ key }) => {
    if (key !== HERE && key !== null) return;
    const items = () => win.localStorage;
    if (owner !== pocketHere(items)) owner = null;
    dropOthers(win);
  });
}

/** Forgets the place kept for a Pocket that isn't here any more. */
function dropOthers(win: Window): void {
  const tab = () => win.sessionStorage;
  const kept = attempt(() => tab().getItem(KEY));
  if (kept && takePlace(tab, () => win.localStorage))
    attempt(() => tab().setItem(KEY, kept));
}

/**
 * As a page loads, before anything reads its address: a link kept from before
 * takes today's form, and the search kept for this page goes in its history
 * entry. An entry of another Pocket's loses its search.
 */
export function settleAddress(win: Window = window): void {
  const { pathname, search, hash } = win.location;
  if (pathname === "/connexion") {
    dropOthers(win);
    return;
  }
  const items = () => win.localStorage;
  const kept = takePlace(() => win.sessionStorage, items);
  const pocket = pocketHere(items);
  const here = pathname + search + hash;
  const place = placeOfLink(here);
  const href = place?.href ?? here;
  const q = place?.q || (kept?.href === here ? kept.q : "");
  // Another page answers it now.
  if (new URL(href, win.location.origin).pathname !== pathname) {
    win.history.replaceState(null, "", href);
    win.location.reload();
    return;
  }
  const {
    [SEARCH_STATE]: had,
    [OWNER_STATE]: of,
    ...state
  } = win.history.state ?? {};
  const others = Boolean(had && of && of !== pocket);
  if (place || q || others)
    win.history.replaceState(
      q
        ? { ...state, [SEARCH_STATE]: q, [OWNER_STATE]: pocket }
        : others
          ? state
          : win.history.state,
      "",
      href,
    );
}
