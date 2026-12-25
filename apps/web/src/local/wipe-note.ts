// What the sign-in page says after a sign-out that left something here: kept
// for this tab until that page reads it, once.
const ITEM = "pocket.wipe.failed";
const NOTED = "pocket:wipe-failed";
/** `part`: something is still here; `kept`: all of it is, and opens again. */
export type WipeFailed = "part" | "kept";
type Items = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Items => window.sessionStorage;

export function noteWipeFailed(
  what: WipeFailed = "part",
  items: () => Items = tab,
): void {
  try {
    items().setItem(ITEM, what);
    window.dispatchEvent(new Event(NOTED));
  } catch {
    // Storage refused: nothing can carry it.
  }
}

/** Runs `heard` when it is noted while the page shows; returns the stop. */
export function onWipeFailed(heard: () => void): () => void {
  window.addEventListener(NOTED, heard);
  return () => window.removeEventListener(NOTED, heard);
}

export function takeWipeFailed(items: () => Items = tab): WipeFailed | null {
  try {
    const what = items().getItem(ITEM);
    if (what === null) return null;
    items().removeItem(ITEM);
    return what === "kept" ? what : "part";
  } catch {
    return null;
  }
}
