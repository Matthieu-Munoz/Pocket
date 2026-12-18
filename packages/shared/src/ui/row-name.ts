// The name of a transaction row (pocket-components § Transaction row): what
// Activity, search, the _Hors plan_ list, account and pot history and the sync
// sheet title an expense, refund or income with. Both apps read it, so they
// can't drift. Callers handle transfers and adjustments before it. Quick add
// (docs/superpowers/specs/2026-12-10-quick-add-design.md § Names everywhere):
// a name titles its row, with or without a line.
import type { Transaction } from "../domain/transactions";

/** 09-content: an expense with no line. */
const UNPLANNED = "Hors plan";

/** A row with no name and no line: _Dépense hors plan_, _Remboursement hors plan_ (once, never again in its subtitle). */
function unplannedTitle(type: string | undefined): string {
  if (type === "expense") return "Dépense hors plan";
  if (type === "refund") return "Remboursement hors plan";
  return UNPLANNED;
}

export type RowName = {
  /** The row's title: the name, else the line's name, else _Hors plan_. */
  primary: string;
  /**
   * The avatar's emoji: the name's, with or without a line; with no name,
   * only on a row with no line (the dashed unplanned avatar). null: the
   * line's group icon, or the dashed avatar empty.
   */
  emoji: string | null;
  /** Under a name, leading the second line: the line's name, else _Hors plan_. */
  lead: string | null;
};

/**
 * With a name (trimmed; a name of spaces is none): the name and its emoji,
 * the line's name leading the second line, or _Hors plan_ with no line or a
 * line that is gone. With no name: the line's row with no emoji, else _Hors
 * plan_ with the row's emoji, as before quick add.
 */
export function rowName(
  tx: Pick<Transaction, "lineId" | "name" | "emoji"> & { type?: string },
  lineName: string | null,
): RowName {
  const name = tx.name?.trim() ?? "";
  if (name !== "") {
    return {
      primary: name,
      emoji: tx.emoji ?? null,
      lead: lineName ?? UNPLANNED,
    };
  }
  if (lineName !== null) {
    return {
      primary: lineName,
      emoji: null,
      lead: null,
    };
  }
  return {
    primary: unplannedTitle(tx.type),
    emoji: tx.emoji ?? null,
    lead: null,
  };
}
