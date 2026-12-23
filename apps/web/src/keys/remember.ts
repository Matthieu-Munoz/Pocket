// Whether this browser keeps its key (_Se souvenir de ce navigateur_): a
// flag set while it keeps it for the tab only. The words made here follow
// the same choice (never kept on a browser that keeps nothing).
import type { Id } from "@pocket/shared";
import { LAST_ROWS_ITEM } from "@/ui/settings/last-rows-item";

/** Set while this browser keeps its key for the tab only (_Se souvenir_ unchecked). */
export const forgetfulKey = (pocketId: Id) =>
  `pocket.keys.forgetful.${pocketId}`;

export function noteRemember(pocketId: Id, remember: boolean): void {
  if (remember) localStorage.removeItem(forgetfulKey(pocketId));
  else {
    localStorage.setItem(forgetfulKey(pocketId), "1");
    // What Réglages had kept here (last-rows.ts): from now on, for the tab.
    localStorage.removeItem(LAST_ROWS_ITEM);
  }
}

export function remembersKey(pocketId: Id): boolean {
  return localStorage.getItem(forgetfulKey(pocketId)) === null;
}
