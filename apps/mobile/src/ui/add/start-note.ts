// A date before the first month's start, in Add and the edit form (add.md §
// States; owner round 4, design §1.1): what it changes, and which edits keep
// the short form of an _Avant Pocket_ entry. The sentence and the rule are
// packages/shared's. Pure.
import {
  beforeStartNote,
  isLate,
  type NotedRow,
  type Transaction,
} from "@pocket/shared";
import type { LocalData } from "@/data/view";

type Calendar = Pick<LocalData, "rules" | "lines" | "accounts">;

const calendarOf = ({ rules, lines, accounts }: Calendar) => ({
  rules,
  lines,
  accounts,
});

/**
 * _Avant le 15 décembre, c’est déjà dans tes soldes…_ for the row as typed
 * (`beforeStartNote`); null from the start on, and for a row the start
 * already settled (typed before it, or its own): its date no longer decides.
 */
export function startNote(
  row: NotedRow,
  original: Transaction | undefined,
  data: Calendar & Pick<LocalData, "transactions">,
): string | null {
  // As stored: `editedRow` clears the flag `isLate` reads.
  const stored = original
    ? (data.transactions.find((t) => t.id === original.id) ?? original)
    : null;
  return beforeStartNote(row, stored, {
    ...calendarOf(data),
    transactions: data.transactions,
  });
}

/**
 * The row as Add edits it. One before-Pocket by its date alone is edited like
 * any other (corrected, the date makes it count); setup's own entries keep
 * the amount and the line only.
 */
export function editedRow(
  original: Transaction | undefined,
  data: Calendar,
): Transaction | undefined {
  if (!original?.beforePocket) return original;
  return isLate(original.date, original, calendarOf(data)) === null
    ? original
    : { ...original, beforePocket: false };
}
