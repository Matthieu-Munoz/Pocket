// The keypad panel's size, known before it is laid out (pocket-components
// § Keypad): Keypad draws with it, and Add gives it to the snackbar from its
// first frame.
import { size, space } from "@pocket/tokens";

/** Windows at least this tall get 72dp rows. */
const TALL_WINDOW = 800;
/** 1 2 3, 4 5 6, 7 8 9, and the last one with 0. */
const ROWS = 4;

export function keypadRowHeight(window: number): number {
  return window >= TALL_WINDOW ? size.keypadKeyHeight : size.keypadKeyMinHeight;
}

/** The whole panel's height, the bottom inset it pads included. */
export function keypadHeight(i: {
  window: number;
  bottomInset: number;
}): number {
  return (
    space[4] +
    ROWS * keypadRowHeight(i.window) +
    (ROWS - 1) * space[2] +
    space[4] +
    i.bottomInset
  );
}
