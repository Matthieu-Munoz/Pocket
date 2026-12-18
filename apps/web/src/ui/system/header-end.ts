import { TOOLTIPS_END } from "./tooltip";

// What a header draws last ends on the content column, the pocket's right
// edge (FX-04): a filled button by its fill, an icon button by its 24px
// glyph, the target reaching 8px past it (the locks' `.top .ib`, `.dt .ib`).

/**
 * An icon button that ends a row laid out in the column. Its tooltip opens
 * end-aligned, so the window's or the dialog's edge never cuts it.
 */
export const ICON_END = `-me-2 ${TOOLTIPS_END}`;

/** The same for a button that ends its row below the large window only. */
export const ICON_END_BELOW_LARGE = `max-large:-me-2 ${TOOLTIPS_END}`;

/** The same in a phone's full-bleed bar (4px at its end); in the column from 600px. */
export const BAR_ICON_END = "me-1 medium:-me-2";

/** A filled button in that bar. */
export const BAR_BUTTON_END = "me-3 medium:me-0";
