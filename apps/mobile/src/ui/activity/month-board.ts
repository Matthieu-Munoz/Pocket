// What the month's board (`MonthView`) shows around its days. A line's page
// (`focus`, Home's _Opérations_) keeps the line's pocket even when the month
// has nothing on the line, or nothing at all, and then says _Aucune opération
// avec ces filtres_: the empty month's _Rien ce mois-ci pour l'instant_ and
// its Add would be wrong there. Pure.

export type BoardParts = {
  pocket: boolean;
  /** `filtered`: _Aucune opération avec ces filtres_; `month`: `EmptyMonth`. */
  empty: "filtered" | "month" | null;
};

export function boardParts(i: {
  /** The month's rows; null while they load. */
  monthRows: number | null;
  /** The days listed (after the pocket's filter). */
  days: number;
  focus: string | null;
  filter: string | null;
}): BoardParts {
  if (i.monthRows === null) return { pocket: false, empty: null };
  const pocket = i.monthRows > 0 || i.focus !== null;
  if (i.days > 0) return { pocket, empty: null };
  return { pocket, empty: i.filter !== null ? "filtered" : "month" };
}

export type FilterChange = { close: true } | { filter: string | null };

/**
 * What a filter change does on the board. On a line's page (`focus`) the
 * line is the page: clearing it (the pocket's X, its part pressed again)
 * closes the page, as Back does, instead of showing the whole month under
 * the line's title. Clearing another filter there (`current`, one the page
 * moved to) returns to the line.
 */
export function filterChange(
  focus: string | null,
  current: string | null,
  next: string | null,
): FilterChange {
  if (focus === null || next !== null) return { filter: next };
  return current === focus ? { close: true } : { filter: focus };
}
