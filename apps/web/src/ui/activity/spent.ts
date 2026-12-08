// The detail pane with nothing selected (patterns § List-detail on web, No
// selection): what the listed operations spent, by group. Same rule as a day
// total: expenses − refunds on any line, bills included, not pot-paid. Pure.
import type { Cents, Group, Line, Transaction } from "@pocket/shared";

export type GroupSpent = {
  /** Null: _Hors plan_. */
  group: Group | null;
  amount: Cents;
};

export function spentByGroup(
  txs: readonly Transaction[],
  world: { lines: readonly Line[]; groups: readonly Group[] },
): { total: Cents; groups: GroupSpent[] } {
  const byGroup = new Map<string | null, Cents>();
  let total = 0;
  for (const tx of txs) {
    if (tx.deletedAt !== null || tx.paidFromPotId !== null) continue;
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
