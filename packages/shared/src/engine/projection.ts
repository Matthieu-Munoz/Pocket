// Coming months and the year grid (docs/spec/02-concepts.md#coming-months,
// docs/design/screens/ahead.md; Phase 5 plan, Decisions, Projections).
// Implemented in Phase 5 (engine-ahead).
import type { YearGridColumn } from "../api/ahead";
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { MonthClose, MonthSnapshot } from "../domain/months";
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  makeMonthKey,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import {
  countedMonthOf,
  lineMonthOf,
  lineRules,
  ownMonthAccounts,
  ownRange,
} from "./account-months";
import { loanRemaining } from "./balances";
import { addMonths, budgetMonthOf, budgetMonthRange } from "./calendar";
import { isSettled } from "./logging";
import { leftToSpend } from "./month";
import { potAvailable, potCovered } from "./pots";
import { dueDate, planFor, planSummary } from "./schedule";
import type {
  ComingMonth,
  Milestone,
  MonthInput,
  PlanContext,
  PlannedLine,
  YearGridRow,
} from "./types";

/**
 * `count` budget months from `from`, from the plan alone (ahead.md § Data):
 *
 * - margin = income − bills (except those a pot pays) − savings − spending,
 *   each at its planned amount (`plannedAmount`: overrides and weekly days
 *   included, no carried entries);
 * - pots start from their available amount today (`balance − owedBack`) plus
 *   the undone pending transfers into them (counted from the month they were
 *   created, so from now), then walk month by month: + planned savings into
 *   them, − the bills they pay, in due-date order (a saving before a bill on
 *   the same day). A pot never goes below zero: the part of a bill it can't
 *   cover counts in that month's bills, so in its margin (`potShort`);
 * - loans start from their remaining today (`loanRemaining` over
 *   `ctx.transactions`) and lose each planned payment until 0; a loan is
 *   listed until the month it reaches 0, not after.
 *
 * The walk starts at the current month, whose occurrences already settled
 * (`isSettled`) are in today's balances and so are skipped (a line on an
 * account with its own month may be ahead: skipped in any month), and walks
 * every month up to `from` before reporting. A line on an account later than
 * the budget is still in an earlier month `today`: its occurrences not settled
 * there yet move the pots and loans in the walk's first month
 * (`earlierOccurrences`), so the figures are the same before and after the
 * payment; that earlier month's bills stay out of every margin. `ctx` must be
 * a `MonthInput` of `today`'s month (the server's `loadMonthInput`, the
 * phone's input of today's month): its `month` is the current month. A `ctx`
 * without `month`, or a `from` before it, throws a `RangeError` (callers
 * reject such a `from` with a 400).
 *
 * Input: `ctx.pots` with their balance over every row, `ctx.transactions`
 * holding every row of the loans' payment lines (for `loanRemaining`) and the
 * current month's rows, with the months around it when an account has its own
 * (for `isSettled`).
 */
export function comingMonths(
  ctx: PlanContext,
  from: MonthKey,
  count: number,
  today: IsoDate,
): ComingMonth[] {
  return walk(ctx, currentOf(ctx, from), from, count, today).months;
}

/**
 * Projection chips over the same months as `comingMonths`, in month order:
 *
 * - `potTarget`: the first month a pot with a target reaches it at the month's
 *   end (not a pot already there today, not a set-aside pot: its bill gives
 *   `potPaysBill`); `amount` the target;
 * - `loanEnd`: the month a loan reaches 0; `lineId` the payment line;
 * - `potPaysBill`: a bill the pot covers in full; `amount` the bill;
 * - `potShort`: a bill the pot covers only in part; `amount` the shortfall,
 *   counted in that month's margin;
 * - `overPlanned`: a negative margin; `amount` how much the plan exceeds
 *   the income (positive).
 */
export function milestones(
  ctx: PlanContext,
  from: MonthKey,
  count: number,
  today: IsoDate,
): Milestone[] {
  return walk(ctx, currentOf(ctx, from), from, count, today).milestones;
}

/**
 * The year view's rows (ahead.md § Web layout: year grid): for each group in
 * plan order, a group row (its lines' sums) then its lines in plan order, then
 * one hors plan row. Cells for the year's budget months from the first month
 * (`rules[0].fromMonth`); a line shows when it has a figure in one of them.
 *
 * - closed month (a live close): the snapshot's planned, and its actual plus
 *   the rows changed after the close (`lateDelta`); a line missing from the
 *   snapshot has no planned figure;
 * - current month and past months not closed (`toClose`): planned (rollover
 *   carry included) over the real figure so far; a dated line not settled
 *   yet has no real figure (it shows its planned amount as due);
 * - future month: planned only.
 *
 * Hors plan has no planned figure. Input: `ctx.transactions` holding every
 * row counting for the year's months.
 */
export function yearGrid(
  ctx: PlanContext,
  year: number,
  today: IsoDate,
): YearGridRow[] {
  const columns = monthsOfYear(ctx, year, today);
  const perMonth = columns.map(({ month, status }) =>
    status === "future"
      ? futureCells(ctx, month)
      : status === "closed"
        ? closedCells(ctx, liveClose(ctx, month) as MonthClose)
        : realCells(ctx, month),
  );

  const rows: YearGridRow[] = [];
  const shown = plannedOrder(ctx).filter((line) =>
    perMonth.some((m) => m.lines.has(line.id)),
  );
  const groupIds = [...new Set(shown.map((l) => l.groupId))];
  for (const groupId of groupIds) {
    const lines = shown.filter((l) => l.groupId === groupId);
    const lineRows: YearGridRow[] = lines.map((line) => ({
      kind: "line",
      groupId,
      lineId: line.id,
      cells: columns.map(({ month }, i) => ({
        month,
        ...(perMonth[i]?.lines.get(line.id) ?? EMPTY),
      })),
    }));
    rows.push({
      kind: "group",
      groupId,
      lineId: null,
      cells: columns.map(({ month }, i) => ({
        month,
        planned: sumOrNull(lineRows.map((r) => r.cells[i]?.planned ?? null)),
        actual: sumOrNull(lineRows.map((r) => r.cells[i]?.actual ?? null)),
      })),
    });
    rows.push(...lineRows);
  }
  rows.push({
    kind: "unplanned",
    groupId: null,
    lineId: null,
    cells: columns.map(({ month }, i) => ({
      month,
      planned: null,
      actual: perMonth[i]?.unplanned ?? null,
    })),
  });
  return rows;
}

/**
 * The year view's columns, as `yearGrid`'s cells: status, the closed month's
 * late change (Σ its `lateChange` carried entries; null when none), _Fin du
 * mois_ (closed: the leftover as closed; current: _Reste à dépenser_ now;
 * otherwise null) over the planned margin (closed: the snapshot's planned
 * totals; current and toClose: Plan's _Marge prévue_; future: the coming
 * month's margin).
 */
export function yearGridColumns(
  ctx: PlanContext,
  year: number,
  today: IsoDate,
): YearGridColumn[] {
  const columns = monthsOfYear(ctx, year, today);
  const current = budgetMonthOf(today, ctx.rules);
  const future = columns.filter((c) => c.status === "future");
  const projected = future[0]
    ? walk(ctx, current, future[0].month, future.length, today).months
    : [];
  return columns.map(({ month, status }) => {
    if (status === "closed") {
      const close = liveClose(ctx, month) as MonthClose;
      const late = ctx.carried.filter(
        (c) => c.reason === "lateChange" && c.fromMonth === month,
      );
      return {
        month,
        status,
        lateChange: late.length
          ? late.reduce((sum, c) => sum + c.amount, 0)
          : null,
        endOfMonthActual: close.snapshot.leftover,
        endOfMonthPlanned: plannedMargin(close.snapshot),
      };
    }
    if (status === "future") {
      return {
        month,
        status,
        lateChange: null,
        endOfMonthActual: null,
        endOfMonthPlanned:
          projected.find((m) => m.month === month)?.margin ?? 0,
      };
    }
    return {
      month,
      status,
      lateChange: null,
      endOfMonthActual:
        status === "current"
          ? leftToSpend(inputFor(ctx, month), today).leftToSpend
          : null,
      endOfMonthPlanned: planSummary(planFor(month, ctx)).margin,
    };
  });
}

// ---- the walk ----

type Walk = { months: ComingMonth[]; milestones: Milestone[] };

type PotEvent = {
  date: IsoDate;
  /** Savings in before bills out on the same day. */
  order: 0 | 1;
  potId: Id;
  line: Line;
  amount: Cents;
  /** Of a month before today's budget month (`earlierOccurrences`). */
  earlier: boolean;
};

/**
 * Today's budget month: `ctx.month`. Pots and loans are today's balances, so
 * the walk has to start at today's month whatever `from` is; a context without
 * it, or a `from` before it, would give wrong figures, so both throw.
 */
function currentOf(ctx: PlanContext, from: MonthKey): MonthKey {
  if (!("month" in ctx) || typeof ctx.month !== "string") {
    throw new RangeError(
      "comingMonths needs a MonthInput of today's month (ctx.month)",
    );
  }
  const current = ctx.month as MonthKey;
  if (from < current) {
    throw new RangeError(
      `comingMonths: from ${from} is before today's month ${current}`,
    );
  }
  return current;
}

/**
 * The payments still to come of months before `current`: on an account later
 * than the budget (the 10th, the budget on the 5th), a line is still in
 * décembre on 7 January. From the line's own month on; not those settled, nor
 * those of a closed month (its close settled or skipped them).
 */
function earlierOccurrences(
  ctx: PlanContext,
  current: MonthKey,
  today: IsoDate,
): PlannedLine[] {
  if (!ownMonthAccounts(ctx.accounts)) return [];
  const since = new Map<Id, MonthKey>();
  let first = current;
  for (const line of ctx.lines) {
    const month = lineMonthOf(line, today, ctx);
    if (month >= current) continue;
    since.set(line.id, month);
    if (month < first) first = month;
  }
  const found: PlannedLine[] = [];
  for (let month = first; month < current; month = addMonths(month, 1)) {
    if (liveClose(ctx, month)) continue;
    for (const p of planFor(month, ctx)) {
      const start = since.get(p.line.id);
      if (start === undefined || month < start) continue;
      if (!isSettled(p.line, month, ctx)) found.push(p);
    }
  }
  return found;
}

function walk(
  ctx: PlanContext,
  current: MonthKey,
  from: MonthKey,
  count: number,
  today: IsoDate,
): Walk {
  const months: ComingMonth[] = [];
  const found: Milestone[] = [];
  if (count <= 0) return { months, milestones: found };

  const livePots = ctx.pots.filter((p) => p.archivedAt === null);
  const pots = new Map<Id, Cents>(
    livePots.map((pot) => [pot.id, potAvailable(pot) + owedIn(ctx, pot.id)]),
  );
  const startPots = new Map(pots);
  const setAside = new Set(
    ctx.lines
      .filter(
        (l) =>
          l.kind === "bill" &&
          l.paidFromPotId !== null &&
          l.archivedAt === null,
      )
      .map((l) => l.paidFromPotId as Id),
  );
  const targetReached = new Set<Id>();

  const loans = new Map<Id, Cents>();
  for (const account of ctx.accounts) {
    if (!isOpenLoan(account)) continue;
    const remaining = loanRemaining(account, ctx.transactions, ctx.lines);
    if (remaining > 0) loans.set(account.id, remaining);
  }

  const last = addMonths(from, count - 1);
  for (let month = current; month <= last; month = addMonths(month, 1)) {
    const reported = month >= from;
    const range = budgetMonthRange(month, ctx.rules);
    const planned = planFor(month, ctx);
    const skip = (line: Line) =>
      (month === current || lineRules(line, ctx) !== ctx.rules) &&
      isSettled(line, month, ctx);

    let income = 0;
    let bills = 0;
    let savings = 0;
    let spending = 0;
    const events: PotEvent[] = [];
    const ended: Array<{ accountId: Id; lineId: Id }> = [];
    /** What an occurrence not in today's balances moves: its pot, its loan. */
    const apply = ({ line, month: of, planned: amount }: PlannedLine) => {
      if (amount <= 0) return;
      const date = dueDate(line, of, ctx);
      const earlier = of < month;
      if (line.kind === "savings" && line.potId !== null) {
        events.push({
          date: date ?? ownRange(line, of, ctx).start,
          order: 0,
          potId: line.potId,
          line,
          amount,
          earlier,
        });
      } else if (line.kind === "bill" && line.paidFromPotId !== null) {
        events.push({
          date: date ?? ownRange(line, of, ctx).end,
          order: 1,
          potId: line.paidFromPotId,
          line,
          amount,
          earlier,
        });
      }
      if (line.kind === "bill" && line.loanAccountId !== null) {
        const remaining = loans.get(line.loanAccountId);
        if (remaining === undefined || remaining <= 0) return;
        const next = Math.max(0, remaining - amount);
        loans.set(line.loanAccountId, next);
        if (next === 0) {
          ended.push({ accountId: line.loanAccountId, lineId: line.id });
        }
      }
    };
    if (month === current) {
      for (const p of earlierOccurrences(ctx, current, today)) apply(p);
    }
    for (const p of planned) {
      const { line, planned: amount } = p;
      if (line.kind === "income") income += amount;
      else if (line.kind === "savings") savings += amount;
      else if (line.kind === "spending") spending += amount;
      else if (line.paidFromPotId === null) bills += amount;
      if (!skip(line)) apply(p);
    }

    events.sort((a, b) =>
      a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1,
    );
    const potMilestones: Milestone[] = [];
    for (const event of events) {
      const balance = pots.get(event.potId);
      if (event.order === 0) {
        if (balance !== undefined)
          pots.set(event.potId, balance + event.amount);
        continue;
      }
      const covered = Math.min(Math.max(balance ?? 0, 0), event.amount);
      if (balance !== undefined) pots.set(event.potId, balance - covered);
      // Its month isn't one of the walk's: neither is what its pot can't cover.
      if (event.earlier) continue;
      const short = event.amount - covered;
      bills += short;
      potMilestones.push({
        month,
        kind: short > 0 ? "potShort" : "potPaysBill",
        potId: event.potId,
        accountId: null,
        lineId: event.line.id,
        amount: short > 0 ? short : event.amount,
      });
    }

    if (!reported) continue;
    const margin = income - bills - savings - spending;
    months.push({
      month,
      range,
      income,
      bills,
      savings,
      spending,
      margin,
      pots: livePots.map((pot) => ({
        potId: pot.id,
        balance: pots.get(pot.id) ?? 0,
      })),
      loans: [...loans]
        .filter(
          ([accountId, remaining]) =>
            remaining > 0 || ended.some((e) => e.accountId === accountId),
        )
        .map(([accountId, remaining]) => ({ accountId, remaining })),
    });
    // Paid off: off the list from next month.
    for (const [accountId, remaining] of loans) {
      if (remaining <= 0) loans.delete(accountId);
    }

    for (const pot of livePots) {
      const target = pot.targetAmount;
      if (target === null || setAside.has(pot.id) || targetReached.has(pot.id))
        continue;
      if ((startPots.get(pot.id) ?? 0) >= target) continue;
      if ((pots.get(pot.id) ?? 0) >= target) {
        targetReached.add(pot.id);
        found.push({
          month,
          kind: "potTarget",
          potId: pot.id,
          accountId: null,
          lineId: null,
          amount: target,
        });
      }
    }
    for (const e of ended) {
      found.push({
        month,
        kind: "loanEnd",
        potId: null,
        accountId: e.accountId,
        lineId: e.lineId,
        amount: null,
      });
    }
    found.push(...potMilestones);
    if (margin < 0) {
      found.push({
        month,
        kind: "overPlanned",
        potId: null,
        accountId: null,
        lineId: null,
        amount: -margin,
      });
    }
  }
  return { months, milestones: found };
}

/** Live, undone pending transfers into the pot: money already promised to it. */
function owedIn(ctx: PlanContext, potId: Id): Cents {
  let sum = 0;
  for (const p of ctx.pendingTransfers) {
    if (p.toPotId === potId && p.doneAt === null && p.deletedAt === null) {
      sum += p.amount;
    }
  }
  return sum;
}

function isOpenLoan(account: Account): boolean {
  return account.kind === "loan" && account.archivedAt === null;
}

// ---- the year grid ----

type ColumnStatus = YearGridColumn["status"];
type Cell = { planned: Cents | null; actual: Cents | null };
type MonthCells = { lines: Map<Id, Cell>; unplanned: Cents | null };

const EMPTY: Cell = { planned: null, actual: null };

/** The year's budget months from the first month, with their status. */
function monthsOfYear(
  ctx: PlanContext,
  year: number,
  today: IsoDate,
): Array<{ month: MonthKey; status: ColumnStatus }> {
  const current = budgetMonthOf(today, ctx.rules);
  const first = ctx.rules
    .map((r) => r.fromMonth)
    .reduce<MonthKey | null>((a, b) => (a === null || b < a ? b : a), null);
  const columns: Array<{ month: MonthKey; status: ColumnStatus }> = [];
  for (let m = 1; m <= 12; m += 1) {
    const month = makeMonthKey(year, m);
    if (first !== null && month < first) continue;
    const status: ColumnStatus =
      month > current
        ? "future"
        : month === current
          ? "current"
          : liveClose(ctx, month)
            ? "closed"
            : "toClose";
    columns.push({ month, status });
  }
  return columns;
}

function liveClose(ctx: PlanContext, month: MonthKey): MonthClose | undefined {
  return ctx.closes.find((c) => c.month === month && c.reopenedAt === null);
}

function plannedMargin(s: MonthSnapshot): Cents {
  return (
    s.planned.income - s.planned.bills - s.planned.savings - s.planned.spending
  );
}

function inputFor(ctx: PlanContext, month: MonthKey): MonthInput {
  return { ...ctx, month, range: budgetMonthRange(month, ctx.rules) };
}

/** Every line in plan order (as `planFor`): group order, then line order. */
function plannedOrder(ctx: PlanContext): Line[] {
  const rank = new Map<string, number>(
    [...ctx.groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g, i) => [g.id, i]),
  );
  const of = (l: Line) => rank.get(l.groupId) ?? Number.MAX_SAFE_INTEGER;
  return [...ctx.lines].sort(
    (a, b) => of(a) - of(b) || a.sortOrder - b.sortOrder,
  );
}

function futureCells(ctx: PlanContext, month: MonthKey): MonthCells {
  const lines = new Map<Id, Cell>();
  for (const p of planFor(month, ctx)) {
    lines.set(p.line.id, { planned: p.planned + p.carried, actual: null });
  }
  return { lines, unplanned: null };
}

/**
 * What a row adds to its cell: on a spending line or hors plan, expenses less
 * the part a pot pays, refunds back out (as _spent_); on a dated line,
 * expenses, income and transfers in, refunds out (as its actual).
 */
function contribution(
  tx: Transaction,
  line: Line | undefined,
  ctx: PlanContext,
): Cents {
  if (!line || line.kind === "spending") {
    if (tx.type === "expense")
      return tx.amount - potCovered(tx, ctx.pendingTransfers);
    if (tx.type === "refund") return -tx.amount;
    return 0;
  }
  if (tx.type === "refund") return -tx.amount;
  if (tx.type === "adjustment") return 0;
  return tx.amount;
}

/** Current and toClose months: planned over the real figures from the rows. */
function realCells(ctx: PlanContext, month: MonthKey): MonthCells {
  const byId = new Map(ctx.lines.map((l) => [l.id, l]));
  const lines = new Map<Id, Cell>();
  for (const p of planFor(month, ctx)) {
    lines.set(p.line.id, {
      planned: p.planned + p.carried,
      actual: p.line.kind === "spending" ? 0 : null,
    });
  }
  let unplanned = 0;
  for (const tx of ctx.transactions) {
    if (tx.deletedAt !== null || countedMonthOf(tx, ctx) !== month) continue;
    const line = tx.lineId === null ? undefined : byId.get(tx.lineId);
    const amount = contribution(tx, line, ctx);
    if (!line) {
      unplanned += amount;
      continue;
    }
    const cell = lines.get(line.id) ?? { planned: null, actual: null };
    lines.set(line.id, { ...cell, actual: (cell.actual ?? 0) + amount });
  }
  return { lines, unplanned };
}

/**
 * A closed month: the snapshot's planned and actual per line, plus the rows
 * changed after the close (`lateDelta`); hors plan the snapshot's plus its own.
 */
function closedCells(ctx: PlanContext, close: MonthClose): MonthCells {
  const s = close.snapshot;
  const lines = new Map<Id, Cell>();
  for (const l of s.lines) {
    lines.set(l.lineId, { planned: l.planned, actual: l.actual });
  }
  const delta = lateDelta(ctx, close);
  for (const [lineId, amount] of delta.lines) {
    const cell = lines.get(lineId) ?? { planned: null, actual: null };
    lines.set(lineId, { ...cell, actual: (cell.actual ?? 0) + amount });
  }
  return { lines, unplanned: s.unplanned + delta.unplanned };
}

/**
 * The rows of a closed month changed after its close: those created after it
 * (still live) count in, those deleted after it (created before) count out.
 * An edit or a move of a row that existed at close keeps its current value
 * on both sides, so it doesn't show per line; the column's `lateChange`
 * (from the carried entries) always has the month's whole net.
 */
function lateDelta(
  ctx: PlanContext,
  close: MonthClose,
): { lines: Map<Id, Cents>; unplanned: Cents } {
  const byId = new Map(ctx.lines.map((l) => [l.id, l]));
  const at = Date.parse(close.closedAt);
  const lines = new Map<Id, Cents>();
  let unplanned = 0;
  for (const tx of ctx.transactions) {
    if (countedMonthOf(tx, ctx) !== close.month) continue;
    const created = Date.parse(tx.createdAt);
    let sign = 0;
    if (created > at && tx.deletedAt === null) sign = 1;
    else if (
      created <= at &&
      tx.deletedAt !== null &&
      Date.parse(tx.deletedAt) > at
    ) {
      sign = -1;
    }
    if (sign === 0) continue;
    const line = tx.lineId === null ? undefined : byId.get(tx.lineId);
    const amount = sign * contribution(tx, line, ctx);
    if (!line) unplanned += amount;
    else lines.set(line.id, (lines.get(line.id) ?? 0) + amount);
  }
  return { lines, unplanned };
}

function sumOrNull(values: Array<Cents | null>): Cents | null {
  let sum: Cents | null = null;
  for (const v of values) if (v !== null) sum = (sum ?? 0) + v;
  return sum;
}
