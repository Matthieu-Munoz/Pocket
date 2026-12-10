// The name of a transaction row (pocket-components § Transaction row): what
// Activity, search, the _Hors plan_ list, account and pot history and the sync
// sheet title an expense or refund with. Both apps read it, so they can't
// drift. Callers handle transfers and adjustments before it.
import type { Transaction } from "../domain/transactions";

/** 09-content: an expense with no line. */
const UNPLANNED = "Hors plan";

export type RowName = {
  /** The row's title: the line's name, else the expense's name, else _Hors plan_. */
  primary: string;
  /** The emoji in the dashed unplanned avatar; null while the expense has a line. */
  emoji: string | null;
  /** _Hors plan_, leading the second line of a named expense with no line. */
  lead: string | null;
  /** The expense's name on the second line of a line's row (where a description would be). */
  nameAsSecondary: string | null;
};

/**
 * With a line (its name given): the line's row, the expense's name kept on
 * the second line, no emoji. With none, or a line that is gone: the
 * expense's own name and emoji, _Hors plan_ leading the second line.
 */
export function rowName(
  tx: Pick<Transaction, "lineId" | "name" | "emoji">,
  lineName: string | null,
): RowName {
  if (lineName !== null) {
    return {
      primary: lineName,
      emoji: null,
      lead: null,
      nameAsSecondary: tx.name ?? null,
    };
  }
  return {
    primary: tx.name ?? UNPLANNED,
    emoji: tx.emoji ?? null,
    lead: tx.name ? UNPLANNED : null,
    nameAsSecondary: null,
  };
}
