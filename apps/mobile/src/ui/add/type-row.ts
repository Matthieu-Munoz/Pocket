// Add's first row: ✕, then the type (_Dépense_, _Revenu_, _Virement_). The
// segments are equal, so the chosen one has its check only when the longest
// label and the check fit a third of what is left (`checkFits`; ledger G-25:
// at 411dp the row's margins took 4dp too many and no type had one, where
// the web's always does). ✕'s 48dp target already holds the air around its
// icon, so nothing else goes before or after it. On a narrower phone (360dp)
// the segments size to their content, and the check stays (`contentFits`).
import { size, space } from "@pocket/tokens";
import { stacksAt } from "../font-scale";

/** The row's end margin, in dp. */
export const TYPE_ROW_END = space[3];

/** What the type has on a `screen` dp wide phone. */
export function typeRowWidth(screen: number): number {
  return screen - size.touchTarget - TYPE_ROW_END;
}

/**
 * The row's top padding: once the types stack (large text), their first
 * segment would start flush under the status bar. ✕ and the first segment,
 * both 48dp, stay centred on each other (audit AT-12).
 */
export function typeRowTop(fontScale: number): number {
  return stacksAt(fontScale) ? space[2] : 0;
}
