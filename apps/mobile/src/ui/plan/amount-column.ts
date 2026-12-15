// Plan's one amount column (audit P3, X1): a line's amount ends at its row's
// 16 inside its container's 8 margin; the receipt and the bands end there too.
import { space } from "@pocket/tokens";

/** The containers' side margin (P6). */
export const CONTAINER_MARGIN = space[2];
/** From the screen's edge to the end of every amount on Plan. */
export const AMOUNT_END = CONTAINER_MARGIN + space[4];
