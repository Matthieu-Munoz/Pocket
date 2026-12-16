// The number settles (06-motion § The signature moment): what Home's hero
// plays when its figure changes. Pure; figure-motion.tsx draws it.
import type { MonthKey } from "@pocket/shared";

/** The figure as last drawn: its text and its box's edges. */
export type ShownHero = {
  month: MonthKey;
  text: string;
  start: number;
  width: number;
};

export type HeroMotion =
  | {
      /** Each changed digit's column rolls from its old digit. */
      kind: "roll";
      from: string;
      /** How far the swipe starts past its edges, in px: the old number's. */
      swipe: { start: number; end: number } | null;
    }
  /** The quiet cross-fade: a sync, or reduced motion. */
  | { kind: "fade"; from: string };

export function heroMotion(
  before: ShownHero | null,
  now: ShownHero & { own: boolean; rolls: boolean; reduced: boolean },
): HeroMotion | null {
  if (!before || before.month !== now.month || before.text === now.text)
    return null;
  const from = before.text;
  const sameShape = from.includes(",") === now.text.includes(",");
  // No digit rolls (only its sign or its thousands went): no roll to end.
  const rolling = lastToRest(rollColumns(from, now.text)) >= 0;
  if (!now.own || !now.rolls || now.reduced || !sameShape || !rolling)
    return { kind: "fade", from };
  // Narrower: the swipe follows. Wider: its new width at once, so that no
  // digit ever sits on the blue card.
  const swipe =
    before.width > now.width && now.width > 0
      ? {
          start: before.start - now.start,
          end: now.start + now.width - (before.start + before.width),
        }
      : null;
  return { kind: "roll", from, swipe };
}

export type RollColumn = {
  char: string;
  /** The digit it rolls from; null when it stays. */
  from: number | null;
  /** A digit's place from the right (`stagger-digit` apart); null otherwise. */
  i: number | null;
};

/**
 * The `i` of the digit that comes to rest last, the leftmost that rolls; -1
 * when none does. Over the whole figure: the roll ends once, not with the
 * cents.
 */
export function lastToRest(columns: readonly RollColumn[]): number {
  return Math.max(
    -1,
    ...columns.map((c) => (c.from === null ? -1 : (c.i ?? -1))),
  );
}

const digit = (char: string) => /\d/.test(char);

/** `to` in columns, each digit against the one at its place from the right in `from` (0 where there was none). */
export function rollColumns(from: string, to: string): RollColumn[] {
  const old = [...from].filter(digit).reverse().map(Number);
  let i = -1;
  return [...to]
    .reverse()
    .map((char): RollColumn => {
      if (!digit(char)) return { char, from: null, i: null };
      i++;
      const before = old[i] ?? 0;
      return { char, from: before === Number(char) ? null : before, i };
    })
    .reverse();
}
