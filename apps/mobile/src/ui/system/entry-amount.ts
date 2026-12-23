// The editors' amount figure (audit RC9, AS-09; the Activité and Plan locks'
// `.amtl`): its size steps and what a keystroke leaves in the field. Pure.
import { moneyDigits } from "@pocket/shared";
import { breakpoint, type } from "@pocket/tokens";
import { stacksAt } from "../font-scale";

const { pocketFigure, balanceNarrow, path, entry } = type.amount;
/**
 * 52, 42, then 30: the lock's figure, its narrow size, the €'s own size.
 * The 52 sits on the lock's 60 line (`.amtl`), the typed amount's line
 * (`entry`), not the pocket figure's 58 (contract request: a 52/60 role).
 */
const STEPS = [
  { ...pocketFigure, lineHeight: entry.lineHeight },
  balanceNarrow,
  path,
] as const;

/** The figure's row: as tall as the object sheets' typed amount (`.ed`'s 64). */
export const ENTRY_ROW = type.amount.entrySheet.lineHeight;

export type EntryFigure = {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
};

/**
 * The size of `shown` (the field's text as drawn): the lock's 52; 42 on a
 * phone narrower than `breakpoint.slim` (the locks' 350), at large text or past five characters; 30 past
 * seven. Characters as typed: a grouping space is not one. The characters count at the phone's text size, so a long value
 * at large text steps down as a longer one would. The lock's sizes already
 * leave room for Plan's steps beside the figure.
 */
export function entryFigure(
  shown: string,
  { fontScale, screen }: { fontScale: number; screen: number },
): EntryFigure {
  // What is typed counts, not the grouping space shown at rest (_12 345_
  // and _12345_ are one size, so focusing doesn't resize the figure).
  const typed = shown.replace(/[\s\u00a0\u202f]/g, "");
  const chars = Math.max(typed.length, 1) * fontScale;
  const step =
    chars > 7
      ? 2
      : screen < breakpoint.slim || chars > 5 || stacksAt(fontScale)
        ? 1
        : 0;
  const t = STEPS[step] ?? path;
  return {
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
  };
}

/** Normalize valid pastes, leaving invalid text for the form to explain. */
export function entryInput(text: string): string {
  if (text === ".") return ",";
  const digits = moneyDigits(text);
  if (!digits) return text;
  return `${digits.negative ? "-" : ""}${digits.whole}${digits.fraction === undefined ? "" : `,${digits.fraction}`}`;
}
