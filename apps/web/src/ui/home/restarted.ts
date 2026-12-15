// The restart is confirmed on its step (`/setup/already`), outside the app's
// layout and its snackbar; Home says so, with _Annuler_. Kept for the tab's
// next Home only: a reload forgets it, as it would the snackbar.
let restarted = false;

/** The restart was confirmed in this tab (false: it was refused). */
export function noteRestarted(value = true): void {
  restarted = value;
}

/** Whether Home has it to say; once. */
export function takeRestarted(): boolean {
  const value = restarted;
  restarted = false;
  return value;
}
