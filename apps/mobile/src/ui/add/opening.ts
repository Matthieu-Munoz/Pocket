// The snackbar while Add opens (G-34). Off the tabs, with no bottom panel, it
// lies at the screen's bottom edge, _Annuler_ where the Add button was: from
// the route's change to Add's own panel, a second tap there undid the
// expense saved just before. So the keypad's panel is there from the press,
// and Add takes it over.
import { snackbarPanels } from "../system/snackbar/panel";

let height = 0;
let off: (() => void) | null = null;

/** The keypad's height to come: the tabs' chrome, which has Add, keeps it. */
export function keypadToCome(next: number): void {
  height = next;
}

/** To call before the route to Add's keypad changes. */
export function addOpening(): void {
  off?.();
  off =
    height > 0 ? snackbarPanels.add({ height, rides: true, behind: 0 }) : null;
}

/** Add's own panel is there. */
export function addOpened(): void {
  off?.();
  off = null;
}
