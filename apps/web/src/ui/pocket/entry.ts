// The history entries this app writes: each says which Pocket it is of. What
// one names (its fragment's records, its search) is read only while that
// Pocket is the one here; another's, or one that says nothing, is read as the
// page alone, and loses them when it is reached.
import { holdsRecord, type Place } from "./address";

/** The history entry's keys for Activité's search, and for its Pocket. */
const SEARCH = "pocketSearch";
const OWNER = "pocketOwner";
/** The Pocket this browser is signed in to; its own item, read by nothing else. */
export const HERE = "pocket.return.of";

export type Tab = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const localItems = (): Tab => window.localStorage;

/** Storage may be refused: the page then opens on its list. */
export function attempt<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

/** The Pocket this tab shows; null until its page is through the gate, and once signed out. */
let owner: string | null = null;
/** This page's sign-in is over: only a page loaded anew owns entries again. */
let over = false;
/** The state of the entry on screen, as it was last written. */
let written: unknown = null;
/** The entry on screen was opened by this page, rather than come back to. */
let opened = false;

/** The Pocket this browser is signed in to, or was when its session ended; null once signed out. */
export function pocketHere(items = localItems): string | null {
  return attempt(() => items().getItem(HERE));
}

export const placesOwner = () => owner;
const current = () => (over ? null : (owner ?? pocketHere()));

/** The state of an entry of the Pocket here. */
function owned(state: unknown): unknown {
  const of = current();
  return of ? { ...(state as object | null), [OWNER]: of } : state;
}

/** Whether what the entry on screen names may be read. */
export function ours(): boolean {
  const of: unknown = window.history.state?.[OWNER];
  return of === undefined
    ? opened && !over
    : typeof of === "string" && of === current();
}

/**
 * Writes a history entry; the only way a search goes in one. `keep`: over the
 * one on screen, with what the router keeps in it.
 */
export function writeEntry(
  { href, q }: Place,
  { replace = false, keep = false } = {},
): void {
  if (!replace && !keep) opened = true;
  const state = keep ? { ...window.history.state } : {};
  delete state[SEARCH];
  if (q) state[SEARCH] = q;
  window.history[replace || keep ? "replaceState" : "pushState"](
    owned(Object.keys(state).length > 0 ? state : null),
    "",
    href,
  );
}

/** The fragment of the entry on screen. */
export function hashOfEntry(): string {
  const { hash } = window.location;
  return holdsRecord(hash) && !ours() ? "" : hash;
}

/** The search kept with the history entry on screen. */
export function searchOfEntry(): string {
  const q: unknown = window.history.state?.[SEARCH];
  return typeof q === "string" && ours() ? q : "";
}

/** The address on screen and its search. */
export function placeOnScreen(): Place {
  const { pathname, search } = window.location;
  return { href: pathname + search + hashOfEntry(), q: searchOfEntry() };
}

/** An entry that isn't of the Pocket here keeps its page alone. */
function strip(): void {
  if (ours()) return;
  const { [SEARCH]: q, [OWNER]: _of, ...state } = window.history.state ?? {};
  const { pathname, search, hash } = window.location;
  if (q === undefined && !holdsRecord(hash)) return;
  window.history.replaceState(state, "", pathname + search);
}

/** The page is through the gate, on `pocketId`'s budget. */
export function ownEntries(pocketId: string, items = localItems): void {
  if (over) return;
  owner = pocketId;
  attempt(() => items().setItem(HERE, pocketId));
  if (!opened) strip();
  else if (window.history.state?.[OWNER] !== pocketId)
    window.history.replaceState(owned(window.history.state), "");
}

/** This browser signs out, here or in another tab. */
export function disownEntries(): void {
  owner = null;
  over = true;
}

/**
 * As a page loads, by a link or an address typed (`link`), sent on by the
 * sign-in page (`signIn`: what its address named is of the Pocket this browser
 * held), or come back to (`back`). The router's own entries say their Pocket
 * from here on.
 */
export function startEntries(by: "link" | "signIn" | "back"): void {
  owner = null;
  over = false;
  opened = by === "link";
  const { history } = window;
  for (const how of ["pushState", "replaceState"] as const) {
    const write = history[how];
    history[how] = (state, unused, href) => {
      if (how === "pushState") opened = true;
      write.call(history, owned(state), unused, href);
      written = history.state;
    };
  }
  if (by === "signIn" && pocketHere()) history.replaceState(history.state, "");
  strip();
  // Before the router's listener and the page's.
  window.addEventListener(
    "popstate",
    () => {
      // Another fragment typed over this page's has no state yet: it is the
      // same page to the router, without the search.
      opened = history.state === null;
      if (opened) {
        const { [SEARCH]: _q, ...state } = (written ?? {}) as Record<
          string,
          unknown
        >;
        window.history.replaceState(state, "");
      }
      written = history.state;
      strip();
    },
    { capture: true },
  );
  // A page the browser kept whole, shown again to another account.
  window.addEventListener("pageshow", ({ persisted }) => {
    if (persisted && owner !== pocketHere()) window.location.reload();
  });
}
