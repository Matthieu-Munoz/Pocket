// The pocket mark's geometry (07-iconography § App icon), split from the
// generated POCKET_GLYPH (scripts/brand/build.py, pnpm brand): the highlighter
// bar and the pocket body under its seam, drawn separately so each takes its
// own token color. Never copy the paths here: they change with the brand build.
import { POCKET_GLYPH } from "@pocket/shared";

const cut = POCKET_GLYPH.d.indexOf("ZM") + 1;

export const MARK_VIEWBOX = POCKET_GLYPH.viewBox;
export const MARK_BAR = POCKET_GLYPH.d.slice(0, cut);
export const MARK_BODY = POCKET_GLYPH.d.slice(cut);
