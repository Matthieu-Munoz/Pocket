// Add's _Sans nom, hors plan_ row and its emoji (D14.7, WT6b), once for both
// apps (docs/design/screens/add.md § Sans nom). The emoji is a mark for this
// one expense: Activité shows it in the dashed circle. It is not a name and
// it is not remembered.

import type { MonthKey } from "../domain/primitives";
import { addMonths } from "../engine/calendar";
import { capitalize } from "../format/dates";
import { NARROW_NBSP } from "../format/money";
import { monthWords } from "./schedule";

/** Add's information line follows the budget month that will receive the row.
 * Account transfers and pot-funded expenses needn't change the carry. */
export function addClosedNote(
  closes: readonly { month: MonthKey; reopenedAt: string | null }[],
  counted: MonthKey,
  current: MonthKey,
  mentionCarry: boolean,
): string | null {
  const live = new Set(
    closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
  );
  if (!live.has(counted)) return null;
  const closed = capitalize(monthWords(counted, current)) + " est clôturé.";
  if (!mentionCarry) return closed;

  // Closes are consecutive. The first open month can still be in the past.
  let into = addMonths(counted, 1);
  while (live.has(into)) into = addMonths(into, 1);
  return (
    closed +
    " La différence sera reportée sur " +
    monthWords(into, current) +
    "."
  );
}

/** Under a line offered for a new name (WB-59): the name its tap keeps. */
export const addKeepsName = (name: string) =>
  `«${NARROW_NBSP}${name}${NARROW_NBSP}»`;

export const ADD_NONAME_COPY = {
  title: "Sans nom, hors plan",
  /** The picker's title for this row. */
  emojiTitle: "Émoji de cette dépense",
  /** The picker's supporting line for this row. */
  emojiSupporting: "Il s’affiche dans Activité. Il n’est pas retenu.",
  /** The avatar button's spoken name. */
  emojiButton: "Émoji de cette dépense, Sans nom, hors plan",
  /** The row's second line once an emoji is chosen: _Hors plan · avec 🍕_. */
  withEmoji: (emoji: string) => `Hors plan · avec ${emoji}`,
  withoutEmoji: "Hors plan",
  /** TalkBack's custom action on the row (Android). */
  chooseAction: "Choisir l’émoji",
} as const;
