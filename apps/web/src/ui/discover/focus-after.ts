"use client";

/**
 * A discovery slip's button opens a sheet, and what is done in it puts the
 * slip away: closed, the browser has no button left to give the focus back
 * to. `next` takes it then. Call it as the button is pressed.
 */
export function focusAfterSheet(next: () => HTMLElement | null | undefined) {
  const opener = document.activeElement;
  const closed = () => {
    // Another over it (_Abandonner les modifications ?_): not over yet.
    if (document.querySelector("dialog:modal")) return;
    document.removeEventListener("close", closed, true);
    if (opener?.isConnected) return;
    const at = document.activeElement;
    // Until the next drawing, a button of the sheet just closed still has it.
    if (at === document.body || at?.closest("dialog:not([open])"))
      next()?.focus({ preventScroll: true });
  };
  document.addEventListener("close", closed, true);
}
