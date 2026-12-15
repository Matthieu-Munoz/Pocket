// The detail pane with nothing selected (patterns § List-detail on web, No
// selection): what the listed operations spent, by group. Same rule as a day
// total: expenses − refunds on any line, bills included, not the part a pot
// paid, nor a row the first month's opening holds. Pure.
import {
  type Cents,
  type Group,
  isCounted,
  type PendingTransfer,
  potCovered,
  type RowContext,
  type Transaction,
} from "@pocket/shared";

/**
 * The rows as the sums count them (Phase 4 Decisions, What counts in the
 * month): a pot-paid expense counts `amount − potCovered`. One its pot
 * covers in full stays pot-paid (left out, as before); one covered in part
 * becomes a plain expense of the rest; one with no live repay (its pending
 * transfer deleted) a plain expense of its whole amount. Only for sums: the
 * rows shown keep their stored amount.
 */
export function countedRows(
  txs: readonly Transaction[],
  pending: readonly PendingTransfer[],
): Transaction[] {
  return txs.map((tx) => {
    if (tx.paidFromPotId === null || tx.type !== "expense") return tx;
    const covered = potCovered(tx, pending as PendingTransfer[]);
    if (covered >= tx.amount) return tx;
    return { ...tx, amount: tx.amount - covered, paidFromPotId: null };
  });
}

export type GroupSpent = {
  /** Null: _Hors plan_. */
  group: Group | null;
  amount: Cents;
};

export function spentByGroup(
  txs: readonly Transaction[],
  world: RowContext & { groups: readonly Group[] },
): { total: Cents; groups: GroupSpent[] } {
  const byGroup = new Map<string | null, Cents>();
  let total = 0;
  for (const tx of txs) {
    if (tx.deletedAt !== null || tx.paidFromPotId !== null) continue;
    if (!isCounted(tx, world)) continue;
    const sign = tx.type === "expense" ? 1 : tx.type === "refund" ? -1 : 0;
    if (sign === 0) continue;
    const line = world.lines.find((l) => l.id === tx.lineId);
    const key = line?.groupId ?? null;
    byGroup.set(key, (byGroup.get(key) ?? 0) + sign * tx.amount);
    total += sign * tx.amount;
  }
  const groups: GroupSpent[] = [...world.groups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((group) => {
      const amount = byGroup.get(group.id);
      return amount === undefined ? [] : [{ group, amount }];
    });
  const unplanned = byGroup.get(null);
  if (unplanned !== undefined) groups.push({ group: null, amount: unplanned });
  return { total, groups };
}
