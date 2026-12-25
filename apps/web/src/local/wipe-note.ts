// What the sign-in page says after a sign-out that left something here: kept
// for this tab until that page reads it, once.
const ITEM = "pocket.wipe.failed";
const NOTED = "pocket:wipe-failed";
type Items = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Items => window.sessionStorage;

export function noteWipeFailed(items: () => Items = tab): void {
  try {
    items().setItem(ITEM, "1");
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

export function takeWipeFailed(items: () => Items = tab): boolean {
  try {
    if (items().getItem(ITEM) === null) return false;
    items().removeItem(ITEM);
    return true;
  } catch {
    return false;
  }
}
