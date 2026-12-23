// The browser's note of the rows Réglages last showed (last-rows.ts), and
// how it goes. Apart: signing out is in every page's code, the rest isn't.
export const LAST_ROWS_ITEM = "pocket.settings.rows";

/**
 * With this browser's copy of the budget, at sign-out and once the account is
 * deleted: the browser's note, or the tab's where it isn't remembered.
 */
export function forgetLastRows(): void {
  try {
    localStorage.removeItem(LAST_ROWS_ITEM);
    sessionStorage.removeItem(LAST_ROWS_ITEM);
  } catch {
    // Storage refused: nothing was kept.
  }
}
