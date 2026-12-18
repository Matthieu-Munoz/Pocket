// The editors' amount figure (audit RC9, AS-09; the Activité and Plan locks'
// `.amtl`): its size steps and what a keystroke leaves in the field. Pure.
import { type } from "@pocket/tokens";
import { stacksAt } from "../font-scale";

const { pocketFigure, balanceNarrow, path } = type.amount;
/** 52, 42, then 30: the lock's figure, its narrow size, the €'s own size. */
const STEPS = [pocketFigure, balanceNarrow, path] as const;

/** The figure's row: as tall as the object sheets' typed amount (`.ed`'s 64). */
export const ENTRY_ROW = type.amount.entrySheet.lineHeight;

export type EntryFigure = {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
};

/**
 * The size of `shown` (the field's text as drawn): the lock's 52; 42 on a
 * phone under 360 wide, at large text or past five characters; 30 past
 * seven. The characters count at the phone's text size and against the
 * row's `share` of the screen (Plan's steps take a third beside it), so a
 * long value at large text steps down as a longer one would.
 */
export function entryFigure(
  shown: string,
  {
    fontScale,
    screen,
    share = 1,
  }: { fontScale: number; screen: number; share?: number },
): EntryFigure {
  const chars = (Math.max(shown.length, 1) * fontScale) / share;
  const step =
    chars > 7 ? 2 : screen < 360 || chars > 5 || stacksAt(fontScale) ? 1 : 0;
  const t = STEPS[step] ?? path;
  return {
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
  };
}

/**
 * A keystroke's text as the form keeps it: a point is the comma, and no
 * grouping space survives (the field groups only at rest).
 */
export function entryInput(text: string): string {
  return text.replace(/\./g, ",").replace(/[\s  ]/g, "");
}
