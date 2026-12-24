// The page a sign-in comes back to, with the record open on it and its
// search. `next` names the page only: the rest waits in this tab.
import { type Place, placeOfLink, SEARCH_STATE } from "./address";

const KEY = "pocket.return";
export type Tab = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Storage may be refused: the page then opens on its list. */
function attempt<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

/** Before the sign-in page takes the screen. */
export function rememberPlace(
  place: () => Place,
  tab: () => Tab = () => window.sessionStorage,
): void {
  attempt(() => tab().setItem(KEY, JSON.stringify(place())));
}

/** The place kept, once: it is forgotten as it is read. */
export function takePlace(
  tab: () => Tab = () => window.sessionStorage,
): Place | null {
  return attempt(() => {
    const kept = tab().getItem(KEY);
    tab().removeItem(KEY);
    const place = kept === null ? null : (JSON.parse(kept) as Partial<Place>);
    return typeof place?.href === "string" && typeof place.q === "string"
      ? { href: place.href, q: place.q }
      : null;
  });
}

/**
 * As a page loads, before anything reads its address: a link kept from before
 * takes today's form, and the search kept for this page goes in its history
 * entry.
 */
export function settleAddress(win: Window = window): void {
  const { pathname, search, hash } = win.location;
  if (pathname === "/connexion") return;
  const kept = takePlace(() => win.sessionStorage);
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
  if (place || q)
    win.history.replaceState(
      { ...win.history.state, ...(q ? { [SEARCH_STATE]: q } : null) },
      "",
      href,
    );
}
