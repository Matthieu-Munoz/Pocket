// Reports (docs/design/screens/reports.md). Implemented in Phase 5
// (engine-close).

import type { MonthClose } from "../domain/months";
import type { Cents, Id, MonthKey } from "../domain/primitives";
import { countedMonthOf } from "./account-months";
import { addMonths, budgetMonthRange } from "./calendar";
import { closePreview, liveClose } from "./close";
import { rowsOfMonth } from "./month";
import { potCovered } from "./pots";
import { planFor } from "./schedule";
import type { GroupTotal, MonthInput, MonthTotals, PlanContext } from "./types";

/**
 * Entrées, Dépenses, Épargné per budget month, `from` to `to` included
 * (reports.md § Data):
 *
 * - a month with a live close (closed, not reopened) reads its snapshot,
 *   moved by its late change row by row (`lateChangeRows`): income, plus
 *   the incomes added after the close; bills + spending + hors plan, plus
 *   what the rows added after the close spent (a late income spends
 *   nothing, a late refund lowers it), plus what the `lateChange` entries
 *   hold beyond those rows (an edit to an earlier row: a −12 € rest is 12 €
 *   more spent); savings lines plus the late ones, plus the month's live
 *   `leftoverToPot` minus its live `coverFromPot`, whatever the choice (a
 *   reclose keeps what an earlier close moved); with none, the leftover
 *   when the close sent it to a pot;
 * - any other month (current, reopened, not closed) is real so far, from
 *   `ctx.transactions` (`closePreview` with every due item unresolved, so
 *   nothing planned counts): settled income and income with no line; bills
 *   less what a pot paid, spending lines and hors plan; settled savings.
 */
export function monthlyTotals(
  ctx: PlanContext,
  from: MonthKey,
  to: MonthKey,
): MonthTotals[] {
  const totals: MonthTotals[] = [];
  for (let month = from; month <= to; month = addMonths(month, 1)) {
    const close = liveClose(ctx.closes, month);
    if (close) {
      const s = close.snapshot;
      const late = lateChangeRows(close, ctx);
      let lateSpent = late.unplanned - late.rest;
      for (const amount of late.onLines.values()) lateSpent += amount;
      totals.push({
        month,
        income: s.income + late.income,
        spending: s.bills + s.spending + s.unplanned + lateSpent,
        saved: s.savings + late.saved + sentToPotOf(ctx, month, close),
      });
      continue;
    }
    const s = closePreview(monthInputOf(ctx, month), []);
    totals.push({
      month,
      income: s.income,
      spending: s.bills + s.spending + s.unplanned,
      saved: s.savings,
    });
  }
  return totals;
}

/**
 * Spending per group this month (reports.md § Data, Group real): expenses −
 * refunds on the group's bill and spending lines, less what a pot pays
 * (`potCovered`), from the month's rows, so a closed month's late changes
 * show on the group they changed. Hors plan is not a group (the snapshot's or
 * `closePreview`'s `unplanned`).
 *
 * The groups, in plan order: those with a bill or spending line planned in
 * the month (a closed month: in its snapshot) or with a row on one. Income
 * and savings lines don't count; a group with none of the above isn't
 * listed. `plannedByGroup` lists the same groups in the same order.
 */
export function spendingByGroup(input: MonthInput): GroupTotal[] {
  return byGroup(input).map(({ groupId, amount }) => ({ groupId, amount }));
}

/**
 * Planned per group, the groups of `spendingByGroup` (reports.md § Data,
 * Group planned): Σ the planned amounts of the group's spending lines (with
 * rollover carry in) and bills, except bills paid from a pot. A month with a
 * live close reads them from its snapshot's lines; others from the plan.
 */
export function plannedByGroup(input: MonthInput): GroupTotal[] {
  return byGroup(input).map(({ groupId, planned }) => ({
    groupId,
    amount: planned,
  }));
}

/** A closed month's late change, row by row (`lateChangeRows`). */
export type LateChangeRows = {
  /** Spent on each bill and spending line (expenses less what a pot paid, refunds out). */
  onLines: Map<Id, Cents>;
  /** Net actuals for the detailed bars when the current ledger reconciles. */
  actuals?: Map<Id, Cents>;
  /** Spent with no line: the hors plan's change. */
  unplanned: Cents;
  /** Income added (income lines and incomes with no line). */
  income: Cents;
  /** Put on savings lines. */
  saved: Cents;
  /**
   * What Σ the month's `lateChange` entries hold beyond these rows: an edit
   * to a row from before the close, whose old amount isn't kept. Signed as
   * the late change (−12 € is 12 € more spent).
   */
  rest: Cents;
};

/**
 * A snapshot retains bill amounts before pot coverage. For the live ledger
 * subtract the exact repayment on each bill. For the historical baseline
 * match closedGroups: distribute the stored coverage to pot-paid bills
 * first, in snapshot order. Spending lines are already net.
 */
export function reportActuals(
  snapshot: MonthClose["snapshot"],
  input: MonthInput,
  historical = false,
) {
  const actuals = new Map(snapshot.lines.map((l) => [l.lineId, l.actual]));
  const bills = snapshot.lines.filter((l) => l.kind === "bill");
  if (!historical) {
    const ids = new Set(bills.map((l) => l.lineId));
    for (const t of rowsOfMonth(input)) {
      if (
        t.type !== "expense" ||
        t.deletedAt !== null ||
        !t.lineId ||
        !ids.has(t.lineId)
      )
        continue;
      actuals.set(
        t.lineId,
        (actuals.get(t.lineId) ?? 0) - potCovered(t, input.pendingTransfers),
      );
    }
    return actuals;
  }
  let covered = bills.reduce((sum, l) => sum + l.actual, 0) - snapshot.bills;
  const paid = new Set(
    input.lines.filter((l) => l.paidFromPotId !== null).map((l) => l.id),
  );
  for (const pass of [true, false]) {
    for (const bill of bills) {
      if (covered <= 0) break;
      if (paid.has(bill.lineId) !== pass) continue;
      const part = Math.min(covered, Math.max(bill.actual, 0));
      actuals.set(bill.lineId, bill.actual - part);
      covered -= part;
    }
  }
  return actuals;
}

/** Each non-zero line needs a row, and each unplanned purchase a witness.
 * Soft-deleted rows still explain their own category. An unknown deletion
 * after purge, a move or a reclassification can explain one missing row.
 */
function accountsForSnapshot(
  input: MonthInput,
  frozen: MonthClose["snapshot"],
): boolean {
  const rows = rowsOfMonth(input);
  const present = new Set(rows.map((t) => t.id));
  const lines = new Set(rows.map((t) => t.lineId));
  const unplanned = rows.filter(
    (t) => t.type === "expense" && t.lineId === null,
  ).length;
  const missing =
    Math.max(0, frozen.unplannedCount - unplanned) +
    frozen.lines.filter((l) => l.actual !== 0 && !lines.has(l.lineId)).length;
  const removals =
    input.closedMonthEdits?.filter(
      (e) =>
        e.month === input.month &&
        (e.kind === "movedOut" ||
          e.kind === "edited" ||
          (e.kind === "deleted" &&
            (!e.transactionId || !present.has(e.transactionId)))),
    ).length ?? 0;
  return missing <= removals && (rows.length > 0 || removals > 0);
}

/**
 * A closed month's late change by what it is (wave 5d): its rows added
 * after the close (live) count as they would have, its rows from before the
 * close deleted since take their part back out. The rows read are
 * `ctx.transactions` of the month, soft-deleted ones included.
 */
export function lateChangeRows(
  close: MonthClose,
  ctx: PlanContext,
): LateChangeRows {
  const total = ctx.carried
    .filter((c) => c.reason === "lateChange" && c.fromMonth === close.month)
    .reduce((a, c) => a + c.amount, 0);
  // An offline transaction may arrive days after its own timestamp. A
  // purged tombstone has no transaction left to date. Prefer the actual
  // ledger whenever it accounts for the complete change from the snapshot.
  // Legacy closes with only partial history still need the log below.
  const input = monthInputOf(ctx, close.month);
  const current = closePreview(input, []);
  const frozen = close.snapshot;
  // A partial import can lose both an expense and an offsetting income.
  // An unrelated edit is not evidence that those rows ever arrived.
  if (
    current.leftToSpend - frozen.leftToSpend === total &&
    accountsForSnapshot(input, frozen)
  ) {
    const actuals = reportActuals(current, input);
    const original = reportActuals(frozen, input, true);
    const onLines = new Map<Id, Cents>();
    for (const [snapshot, amounts, sign] of [
      [current, actuals, 1],
      [frozen, original, -1],
    ] as const) {
      for (const line of snapshot.lines) {
        if (line.kind !== "bill" && line.kind !== "spending") continue;
        const delta =
          (onLines.get(line.lineId) ?? 0) +
          sign * (amounts.get(line.lineId) ?? 0);
        if (delta === 0) onLines.delete(line.lineId);
        else onLines.set(line.lineId, delta);
      }
    }
    const spent = [...onLines.values()].reduce((sum, n) => sum + n, 0);
    // Reconcile category changes before trusting the line detail.
    if (
      spent ===
      current.bills + current.spending - frozen.bills - frozen.spending
    ) {
      return {
        onLines,
        actuals,
        income: current.income - frozen.income,
        saved: current.savings - frozen.savings,
        unplanned: current.unplanned - frozen.unplanned,
        rest: 0,
      };
    }
  }
  const closedAt = Date.parse(close.closedAt);
  const after = (at: string | null | undefined) =>
    at != null && Date.parse(at) > closedAt;
  const lines = new Map(ctx.lines.map((l) => [l.id, l]));
  const onLines = new Map<Id, Cents>();
  let unplanned = 0;
  let income = 0;
  let saved = 0;
  for (const tx of ctx.transactions) {
    if (countedMonthOf(tx, ctx) !== close.month) {
      continue;
    }
    const added = after(tx.createdAt);
    const sign =
      tx.deletedAt === null
        ? added
          ? 1
          : 0
        : !added && after(tx.deletedAt)
          ? -1
          : 0;
    if (sign === 0) continue;
    const spent =
      tx.type === "expense"
        ? tx.amount - potCovered(tx, ctx.pendingTransfers)
        : tx.type === "refund"
          ? -tx.amount
          : 0;
    const line = tx.lineId === null ? undefined : lines.get(tx.lineId);
    if (!line) {
      unplanned += sign * spent;
      if (tx.type === "income") income += sign * tx.amount;
    } else if (line.kind === "bill" || line.kind === "spending") {
      onLines.set(line.id, (onLines.get(line.id) ?? 0) + sign * spent);
    } else if (tx.type !== "adjustment") {
      const amount = tx.type === "refund" ? -tx.amount : tx.amount;
      if (line.kind === "income") income += sign * amount;
      else saved += sign * amount;
    }
  }
  let spentOnLines = 0;
  for (const amount of onLines.values()) spentOnLines += amount;
  const explained = income - saved - spentOnLines - unplanned;
  return { onLines, unplanned, income, saved, rest: total - explained };
}

// ---- helpers ----

function monthInputOf(ctx: PlanContext, month: MonthKey): MonthInput {
  return { ...ctx, month, range: budgetMonthRange(month, ctx.rules) };
}

/**
 * What the month's closes sent to a pot (+) or took from one (−): its live
 * `leftoverToPot` (+) and `coverFromPot` (−) transfers, netted, whatever the
 * latest close's choice (a reclose keeps what an earlier close moved, like
 * `alreadySent` in close.ts). A month with none (closed before the app kept
 * them) falls back on its close: its stored split's pot share (D14), else
 * the leftover when it went to a pot.
 */
export function sentToPotOf(
  ctx: PlanContext,
  month: MonthKey,
  close: Pick<MonthClose, "leftoverChoice" | "leftoverSplit" | "snapshot">,
): Cents {
  let net = 0;
  let found = false;
  for (const p of ctx.pendingTransfers) {
    if (p.sourceMonth !== month || p.deletedAt !== null) continue;
    if (p.kind === "leftoverToPot") net += p.amount;
    else if (p.kind === "coverFromPot") net -= p.amount;
    else continue;
    found = true;
  }
  if (found) return net;
  if (close.leftoverSplit) return close.leftoverSplit.pot;
  return close.leftoverChoice?.kind === "pot" ? close.snapshot.leftover : 0;
}

type GroupFigures = { groupId: Id; amount: Cents; planned: Cents };

function byGroup(input: MonthInput): GroupFigures[] {
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  const figures = new Map<Id, GroupFigures>();
  const at = (groupId: Id) => {
    let f = figures.get(groupId);
    if (!f) {
      f = { groupId, amount: 0, planned: 0 };
      figures.set(groupId, f);
    }
    return f;
  };

  // Planned: the snapshot of a live close, else the plan.
  const close = liveClose(input.closes, input.month);
  const plannedRows = close
    ? close.snapshot.lines.map((r) => ({
        line: lines.get(r.lineId),
        planned: r.planned,
      }))
    : planFor(input.month, input).map((p) => ({
        line: p.line,
        planned: p.planned + p.carried,
      }));
  for (const { line, planned } of plannedRows) {
    if (!line || (line.kind !== "bill" && line.kind !== "spending")) continue;
    const f = at(line.groupId);
    if (!(line.kind === "bill" && line.paidFromPotId !== null)) {
      f.planned += planned;
    }
  }

  // Real: the month's rows.
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null || tx.lineId === null) continue;
    if (countedMonthOf(tx, input) !== input.month) {
      continue;
    }
    const line = lines.get(tx.lineId);
    if (!line || (line.kind !== "bill" && line.kind !== "spending")) continue;
    let amount = 0;
    if (tx.type === "expense") {
      amount = tx.amount - potCovered(tx, input.pendingTransfers);
    } else if (tx.type === "refund") amount = -tx.amount;
    else continue;
    at(line.groupId).amount += amount;
  }

  const rank = new Map(
    [...input.groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g, i) => [g.id, i]),
  );
  const order = (id: Id) => rank.get(id) ?? Number.MAX_SAFE_INTEGER;
  return [...figures.values()].sort(
    (a, b) => order(a.groupId) - order(b.groupId),
  );
}
