// A device can post automatic entries without an earlier payoff in its
// history. Project the merged ledger without writing tombstones: a later
// pull can still bring a real edit, or an undo of the payment.
import type { Line } from "../domain/lines";
import type { Transaction } from "../domain/transactions";
import { loanRemaining } from "../engine/balances";
import type { MonthStartRule } from "../engine/calendar";
import { isCounted } from "../engine/first-month";
import { dueDate, scheduledIn } from "../engine/schedule";
import { originOf } from "../local/hlc";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";

function untouched(state: LocalState, row: Transaction, line: Line): boolean {
  const record = state.record("transaction", row.id);
  const month = row.occurrenceMonth;
  return (
    !!record &&
    originOf(record).startsWith("0000000000000-0000-") &&
    record.data?.tags.length === 0 &&
    month !== null &&
    row.countsFor === month &&
    row.id === idFor("transaction", [line.id, month]) &&
    row.createdAt === `${row.date}T00:00:00.000Z` &&
    row.updatedAt === row.createdAt &&
    row.description === null &&
    row.emoji === null &&
    row.name === null &&
    row.clientOpId === null &&
    row.potId === null &&
    row.paidFromPotId === null &&
    row.toAccountId === null &&
    row.toPotId === null &&
    line.kind === "bill" &&
    line.automatic &&
    line.frequency === "monthly" &&
    line.instalmentCount === null &&
    line.paidFromPotId === null &&
    line.defaultAccountId === row.accountId
  );
}

/** Bills superseded by a prior explicit payment. Ambiguous entries stay. */
export function effectiveLoanTransactions(
  state: LocalState,
  rows: Transaction[],
  rules: MonthStartRule[],
): Transaction[] {
  const first = rules[0]?.fromMonth;
  if (!first) return rows;
  const lines = state.all("line").filter((l) => l.loanAccountId !== null);
  if (!lines.length) return rows;
  const byId = new Map(lines.map((l) => [l.id, l]));
  const explicit = rows.filter(
    (t) =>
      t.deletedAt === null &&
      !t.beforePocket &&
      (t.type === "adjustment" ||
        t.type === "refund" ||
        (t.lineId && byId.has(t.lineId) && t.source !== "automatic")),
  );
  if (!explicit.some((t) => t.type === "expense")) return rows;

  const calendar = { rules, lines, accounts: state.all("account") };
  const closes = state.all("monthClose");
  const overrides = state.all("lineOverride");
  const linked = new Set(
    state
      .records("pendingTransfer")
      .flatMap(({ data }) =>
        data ? [data.sourceTransactionId, data.transferTransactionId] : [],
      ),
  );
  for (const edit of state.all("closedMonthEdit"))
    linked.add(edit.transactionId);

  // Process in due order. The order records arrived on each device cannot
  // decide which of two instalments consumes the remaining principal.
  const posted: Transaction[] = [];
  const omitted = new Set<Transaction>();
  const keep = (row: Transaction) => {
    const month = row.occurrenceMonth;
    if (
      row.source !== "automatic" ||
      row.type !== "expense" ||
      row.deletedAt !== null ||
      row.beforePocket ||
      !row.lineId ||
      !month ||
      month < first ||
      linked.has(row.id)
    )
      return true;
    const line = byId.get(row.lineId);
    if (!line?.loanAccountId || !untouched(state, row, line)) return true;
    const loan = state.get("account", line.loanAccountId);
    const payer = state.get("account", row.accountId);
    if (
      loan?.kind !== "loan" ||
      loan.startingBalance <= 0 ||
      !payer ||
      payer.kind === "loan" ||
      payer.monthStart.length ||
      payer.startingDate > row.date ||
      !isCounted(row, calendar) ||
      !scheduledIn(line, month, calendar) ||
      dueDate(line, month, calendar) !== row.date
    )
      return true;

    const close = closes.find(
      (c) => c.month === month && c.reopenedAt === null,
    );
    const skip = close?.effects.skippedLineIds.includes(line.id);
    const override = overrides.find(
      (o) => o.lineId === line.id && o.month === month,
    );
    const planned = skip
      ? close?.effects.replacedOverrides?.find((o) => o.lineId === line.id)
          ?.amount
      : override?.amount;
    if ((planned ?? line.amount) !== row.amount) return true;

    const payments = explicit.filter(
      (t) =>
        t.lineId === line.id &&
        t.accountId === payer.id &&
        t.type === "expense" &&
        t.paidFromPotId === null &&
        t.potId === null &&
        t.date >= loan.startingDate &&
        t.date >= payer.startingDate &&
        t.date < row.date &&
        t.createdAt < row.createdAt &&
        !linked.has(t.id),
    );
    if (!payments.length) return true;
    // A real validation of this exact occurrence already settled it, even
    // when other payments remain. A note or restore changes updatedAt,
    // but neither moves the occurrence nor creates a second payment.
    const confirmations = payments.filter(
      (t) =>
        t.source === "due" &&
        t.countsFor === month &&
        t.occurrenceMonth === month,
    );
    if (confirmations.length > 1) return true;
    const validated = confirmations[0];
    const actual = close?.snapshot.lines.find(
      (l) => l.lineId === line.id,
    )?.actual;
    if (actual && actual !== validated?.amount) return true;
    if (validated) return false;

    // Project the same whole-instalment rule as loanCoversPayment. Only
    // include earlier automatic postings for this bill and increases up to
    // its due date. A later note or restore preserves the payment date.
    const increases = explicit.filter(
      (t) =>
        t.date <= row.date &&
        (t.type === "refund" || (t.type === "adjustment" && t.amount > 0)),
    );
    const previous = posted.filter(
      (t) =>
        t.date < row.date && t.lineId === line.id && t.accountId === payer.id,
    );
    return (
      loanRemaining(loan, [...payments, ...increases, ...previous], lines) >=
      row.amount
    );
  };
  for (const row of rows
    .filter((t) => t.source === "automatic" && t.lineId && byId.has(t.lineId))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    if (keep(row)) posted.push(row);
    else omitted.add(row);
  }
  return omitted.size ? rows.filter((row) => !omitted.has(row)) : rows;
}
