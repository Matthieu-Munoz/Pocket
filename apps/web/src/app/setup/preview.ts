// Step 6's preview, _Reste à dépenser aujourd’hui_ (setup.md § Step 6): the
// figure Home will show once setup is done, computed with the engine's
// `leftToSpend` on the month as step 6 describes it (plan 2026-12-09 § Wave
// 3a decisions): unchecked income, bill and savings lines at their planned
// amounts, checked ones at the amounts entered, the day-to-day spending as
// entered, nothing carried in (a first month). What the cache already holds
// for the month plays no part: the preview is what the step will record.
// The same as Android's (apps/mobile/src/ui/setup/preview.ts), so both apps
// show the same figure.
import {
  budgetMonthOf,
  budgetMonthRange,
  type Cents,
  type Id,
  type IsoDate,
  type LineKind,
  leftToSpend,
  type MonthKey,
  type PlanContext,
  type Transaction,
  type TransactionType,
} from "@pocket/shared";
import type { AlreadyInput, AlreadyRow } from "./already";

const TYPE_BY_KIND: Record<Exclude<LineKind, "spending">, TransactionType> = {
  income: "income",
  bill: "expense",
  savings: "transfer",
};

/** A row the engine counts as the month's (never stored, never shown). */
function entry(
  n: number,
  type: TransactionType,
  amount: Cents,
  lineId: Id | null,
  today: IsoDate,
  month: MonthKey,
): Transaction {
  const stamp = `${today}T00:00:00.000Z`;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as Id,
    createdAt: stamp,
    updatedAt: stamp,
    type,
    amount,
    date: today,
    countsFor: month,
    accountId: "00000000-0000-4000-8000-000000000000" as Id,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: true,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
  } as Transaction;
}

/** _Reste à dépenser aujourd’hui_ for step 6 as it stands. */
export function alreadyPreview(
  rows: readonly AlreadyRow[],
  input: AlreadyInput,
  ctx: PlanContext,
  today: IsoDate,
): Cents {
  const month = budgetMonthOf(today, ctx.rules);
  const txs: Transaction[] = [];
  const add = (type: TransactionType, amount: Cents, lineId: Id | null) => {
    if (amount > 0)
      txs.push(entry(txs.length + 1, type, amount, lineId, today, month));
  };

  for (const row of rows) {
    if (!input.checked.has(row.line.id)) continue;
    const typed = input.amounts.get(row.line.id);
    // Emptied: still counted at the plan until an amount is typed.
    if (typed == null) continue;
    const kind = row.line.kind;
    if (kind !== "spending") add(TYPE_BY_KIND[kind], typed, row.line.id);
  }
  // Checked rows at their planned amount count the same as unchecked ones.

  let detailed = 0;
  if (input.detail) {
    for (const [lineId, amount] of input.byLine) {
      if (!amount) continue;
      add("expense", amount, lineId);
      detailed += amount;
    }
  }
  const rest = (input.total ?? 0) - detailed;
  if (rest > 0) add("expense", rest as Cents, null);

  return leftToSpend(
    {
      ...ctx,
      month,
      range: budgetMonthRange(month, ctx.rules),
      transactions: txs,
      carried: [],
    },
    today,
  ).leftToSpend;
}
