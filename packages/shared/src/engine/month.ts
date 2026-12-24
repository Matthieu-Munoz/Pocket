// This month's figures (docs/spec/02-concepts.md#left-to-spend-this-month-one-pool,
// #line-progress, #rollover, #lines-on-their-day). Implemented in Phase 3
// (engine-month); the pot and loan parts in Phase 4 (engine-pots).
import { isUndated, type Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import {
  type CalendarContext,
  countedMonthOf,
  lineMonthOf,
  ownMonthAccounts,
  ownRange,
  rowCalendarKey,
} from "./account-months";
import { loanRemaining } from "./balances";
import {
  addMonths,
  budgetMonthRange,
  type DateRange,
  daysLeft,
  weekOf,
} from "./calendar";
import { countedRange, withOpening } from "./first-month";
import { parisDayOf } from "./paris-day";
import { potAvailable, potCovered } from "./pots";
import {
  dayLeftOut,
  lastMonthOf,
  planFor,
  plannedAmount,
  plannedIn,
  scheduledIn,
  weeklyBase,
} from "./schedule";
import type {
  AutomaticEntry,
  DueItem,
  LeftToSpend,
  LineOverrideChange,
  LineProgress,
  MonthInput,
  MoveSources,
  PlanContext,
} from "./types";

// ---- membership and amounts ----

/**
 * Rows by the month they count for (`countedMonthOf`), per rows array and
 * calendar (`rowCalendarKey`; Phase 7, F1: a view walks many months over the
 * same history, and each formula used to scan all of it). Rows, rules, lines
 * and accounts are data, never changed in place: a new history is a new
 * array. `input.transactions` may hold other months' rows (this week's days
 * in the previous month), so every formula decides membership here.
 */
const byMonth = new WeakMap<
  readonly Transaction[],
  WeakMap<object, Map<MonthKey, Transaction[]>>
>();

/** The rows (live and deleted) that count for the input's month, in the input's order. */
export function rowsOfMonth(input: MonthInput): Transaction[] {
  let perCalendar = byMonth.get(input.transactions);
  if (!perCalendar) {
    perCalendar = new WeakMap();
    byMonth.set(input.transactions, perCalendar);
  }
  const calendar = rowCalendarKey(input);
  let months = perCalendar.get(calendar);
  if (!months) {
    months = new Map();
    for (const tx of input.transactions) {
      const month = countedMonthOf(tx, input);
      const rows = months.get(month);
      if (rows) rows.push(tx);
      else months.set(month, [tx]);
    }
    perCalendar.set(calendar, months);
  }
  return months.get(input.month) ?? [];
}

/** Live rows that count for the input's month. */
function liveInMonth(input: MonthInput): Transaction[] {
  return rowsOfMonth(input).filter((tx) => tx.deletedAt === null);
}

/**
 * What a row adds to spending: expenses minus the part a pot pays
 * (`potCovered`: its live `potRepay`, done or not), refunds back out,
 * nothing for income, transfers and adjustments. An expense marked pot-paid
 * with no live repay (deleted, or the pot was empty) counts in full.
 */
function spendingOf(tx: Transaction, pending: PendingTransfer[]): Cents {
  if (tx.type === "expense") return tx.amount - potCovered(tx, pending);
  if (tx.type === "refund") return -tx.amount;
  return 0;
}

/**
 * The lines whose purchase is made, for _Sans date fixe_ (`isUndated`): the
 * rows' expenses less their refunds are above 0. In full, a pot's part too: a
 * haircut a pot paid is done, though it takes nothing from the month.
 * Refunded, deleted or moved away, it is to be made again.
 */
export function purchasedLines(rows: readonly Transaction[]): Set<string> {
  const net = new Map<string, Cents>();
  for (const tx of rows) {
    if (tx.deletedAt !== null || tx.lineId === null) continue;
    const amount =
      tx.type === "expense" ? tx.amount : tx.type === "refund" ? -tx.amount : 0;
    net.set(tx.lineId, (net.get(tx.lineId) ?? 0) + amount);
  }
  return new Set([...net].flatMap(([id, n]) => (n > 0 ? [id] : [])));
}

/**
 * What is left on a spending line in its month, below 0 when over: planned −
 * spent. With no date (`done` is there), all or nothing: its whole plan until
 * the purchase is made, then nothing, whatever it cost less than planned.
 */
export function lineRoom(
  p: Pick<LineProgress, "planned" | "spent" | "done">,
): Cents {
  if (p.done === false) return p.planned;
  const room = p.planned - p.spent;
  return p.done ? Math.min(0, room) : room;
}

/**
 * What a row adds to a dated line's actual: expenses, income and transfers
 * in, refunds back out; adjustments nothing (they still settle the line, as
 * for `isSettled`). The full amount: what a pot pays comes off in
 * `committed` only (`coveredByLine`), so a due item still shows what was paid.
 */
function actualOf(tx: Transaction): Cents {
  switch (tx.type) {
    case "expense":
    case "income":
    case "transfer":
      return tx.amount;
    case "refund":
      return -tx.amount;
    case "adjustment":
      return 0;
  }
}

/** The line a row is on, or undefined for hors plan (no line, or a line not in the input). */
function lineOfTx(tx: Transaction, lines: Map<string, Line>): Line | undefined {
  return tx.lineId === null ? undefined : lines.get(tx.lineId);
}

function linesById(input: MonthInput): Map<string, Line> {
  return new Map(input.lines.map((l) => [l.id, l]));
}

/**
 * Per dated line (income, bill, savings) with a live row counting for the
 * month: the net of those rows. Present in the map = settled.
 */
function datedActuals(
  live: Transaction[],
  lines: Map<string, Line>,
): Map<string, Cents> {
  const actuals = new Map<string, Cents>();
  for (const tx of live) {
    const line = lineOfTx(tx, lines);
    if (!line || line.kind === "spending") continue;
    actuals.set(line.id, (actuals.get(line.id) ?? 0) + actualOf(tx));
  }
  return actuals;
}

/** Per dated line: the part of its live rows a pot pays (`potCovered`). */
function coveredByLine(
  live: Transaction[],
  lines: Map<string, Line>,
  pending: PendingTransfer[],
): Map<string, Cents> {
  const covered = new Map<string, Cents>();
  for (const tx of live) {
    const line = lineOfTx(tx, lines);
    if (!line || line.kind === "spending" || tx.type !== "expense") continue;
    const part = potCovered(tx, pending);
    if (part > 0) covered.set(line.id, (covered.get(line.id) ?? 0) + part);
  }
  return covered;
}

/** What each pot can still cover today (`potAvailable`: `balance − owedBack`), by pot id. */
function availableByPot(input: MonthInput): Map<string, Cents> {
  return new Map(input.pots.map((pot) => [pot.id, potAvailable(pot)]));
}

/** The days of today's week (Monday to Sunday) inside the range, from today on. */
function daysLeftInWeek(range: DateRange, today: IsoDate): number {
  const week = weekOf(today);
  // IsoDate strings compare in date order (Math.min/max would read them as numbers).
  let { start, end } = week;
  if (range.start > start) start = range.start;
  if (range.end < end) end = range.end;
  if (start > end) return 0;
  return daysLeft({ start, end }, today);
}

// ---- the figures ----

/** What a line puts in the month: its plan, and what the month counts for it. */
export type MonthPart = {
  line: Line;
  /** In _Marge prévue_ (`planSummary`): 0 for a bill a pot pays, and for a line the month doesn't plan. */
  planned: Cents;
  /**
   * What the month counts. A dated line: its real amount once settled, else
   * its plan, less what a pot pays. A spending line: its expenses − refunds.
   */
  counted: Cents;
  /**
   * A planned spending line's plan not spent yet (`lineRoom`), never below 0;
   * 0 for any other. The surprises line (D14, `catchesUnplanned`) also counts the
   * month's hors plan against it: `max(0, planned − counted − unplanned)`.
   */
  remaining: Cents;
  /** _Sans date fixe_, its purchase made: what it cost less goes back to the month. */
  done?: true;
  /**
   * The surprises line only: the month's hors plan it holds (expenses −
   * refunds on no line, less a pot's part). Those rows stay _Hors plan_
   * (`loose`); a view adds `counted + unplanned` for the line's real, and
   * never the hors plan a second time.
   */
  unplanned?: Cents;
};

/** What the month is made of besides its opening and its carried entries. */
export type MonthParts = {
  /** The planned lines in plan order, then those with rows the month doesn't plan. */
  lines: MonthPart[];
  /** The rows on no line, with what each adds to the month: income and refunds up, expenses (less a pot's part) down. */
  loose: { tx: Transaction; amount: Cents }[];
  beforePocketSpent: Cents;
};

/**
 * The one reading of the month behind `leftToSpend` and _D’où vient ton
 * reste_ (`breakdownView`), so the two can't disagree:
 *
 * - a settled dated line counts its rows, less their `potCovered`, also in a
 *   month it isn't planned in; one not settled its plan;
 * - a bill not settled yet and paid from a pot counts only what the pot can't
 *   cover today, `max(0, planned − available)`, bills sharing a pot drawing
 *   on it in plan order (`input.pots`: balances over every row);
 * - spending lines and loose rows count expenses − refunds, less what a pot
 *   pays;
 * - the surprises line (D14: one live spending line with `catchesUnplanned`)
 *   keeps as remaining only what the month's hors plan hasn't used:
 *   `spent` and so `leftToSpend` don't move, the forecast does.
 */
export function monthParts(input: MonthInput): MonthParts {
  const byId = linesById(input);
  const live = liveInMonth(input);
  const actuals = datedActuals(live, byId);
  const pending = input.pendingTransfers;
  const covered = coveredByLine(live, byId, pending);

  const purchased = purchasedLines(live);
  const spentByLine = new Map<string, Cents>();
  const loose: MonthParts["loose"] = [];
  let beforePocketSpent = 0;
  for (const tx of live) {
    const line = lineOfTx(tx, byId);
    if (line && line.kind !== "spending") continue;
    const spending = spendingOf(tx, pending);
    if (tx.beforePocket) beforePocketSpent += spending;
    if (line) {
      spentByLine.set(line.id, (spentByLine.get(line.id) ?? 0) + spending);
      continue;
    }
    const amount = tx.type === "income" ? tx.amount : -spending;
    if (amount !== 0) loose.push({ tx, amount });
  }

  // What the hors plan spent (expenses − refunds, less a pot's part).
  let unplanned = 0;
  for (const { tx, amount } of loose)
    if (tx.type !== "income") unplanned -= amount;
  let catches = true;

  const parts: MonthPart[] = [];
  const planned = new Set<string>();
  const settledPart = (lineId: string, actual: Cents) =>
    actual - (covered.get(lineId) ?? 0);
  let available: Map<string, Cents> | null = null;
  for (const p of planFor(input.month, input)) {
    const { line } = p;
    const total = p.planned + p.carried;
    planned.add(line.id);
    if (line.kind === "spending") {
      const counted = spentByLine.get(line.id) ?? 0;
      if (line.catchesUnplanned && catches) {
        catches = false;
        parts.push({
          line,
          planned: total,
          counted,
          // Only hors plan already spent comes off the line: net refunds
          // (unplanned < 0) never push its remaining above the plan.
          remaining: Math.max(0, total - counted - Math.max(0, unplanned)),
          unplanned,
        });
        continue;
      }
      const done = isUndated(line) ? purchased.has(line.id) : undefined;
      parts.push({
        line,
        planned: total,
        counted,
        remaining: Math.max(
          0,
          lineRoom({ planned: total, spent: counted, done }),
        ),
        ...(done && { done }),
      });
      continue;
    }
    const potId = line.kind === "bill" ? line.paidFromPotId : null;
    const part = { line, planned: potId === null ? total : 0, remaining: 0 };
    const actual = actuals.get(line.id);
    if (actual !== undefined) {
      parts.push({ ...part, counted: settledPart(line.id, actual) });
      continue;
    }
    if (potId === null || total <= 0) {
      parts.push({ ...part, counted: total });
      continue;
    }
    available ??= availableByPot(input);
    const left = available.get(potId) ?? 0;
    const fromPot = Math.min(Math.max(left, 0), total);
    available.set(potId, left - fromPot);
    parts.push({ ...part, counted: total - fromPot });
  }
  for (const [lineId, amount] of [
    ...[...actuals].map(([id, a]) => [id, settledPart(id, a)] as const),
    ...spentByLine,
  ]) {
    const line = byId.get(lineId);
    if (line && !planned.has(lineId)) {
      parts.push({ line, planned: 0, counted: amount, remaining: 0 });
    }
  }
  return { lines: parts, loose, beforePocketSpent };
}

/**
 * The month's figures (docs/spec/02-concepts.md#left-to-spend-this-month-one-pool).
 *
 * `leftToSpend`, what is available = expected income + carried in − committed
 * − spent, plus the first month's `opening`, the balances it started from:
 *
 * - expected income: income lines at their actual when settled, else planned,
 *   plus income with no line;
 * - committed: bill and savings lines the same way, less what a pot pays;
 * - spent: expenses − refunds on spending lines and hors plan, less what a
 *   pot pays; `beforePocketSpent` is the before-Pocket part of it;
 * - carried in: every carried entry into the month.
 *
 * `forecast`, _Reste à dépenser_ = `leftToSpend` − what each spending line
 * still plans (`MonthPart.remaining`): a planned purchase doesn't move it.
 * _Par jour_ = floor(forecast ÷ days left), _jusqu’à dimanche_ = floor(
 * forecast × days left in this week inside the month ÷ days left); both 0
 * when the forecast is ≤ 0.
 *
 * Input: the rows counting for the month (and the week's).
 */
export function leftToSpend(input: MonthInput, today: IsoDate): LeftToSpend {
  const { lines, loose, beforePocketSpent } = monthParts(input);
  let spent = 0;
  let expectedIncome = 0;
  let committed = 0;
  let remaining = 0;
  for (const part of lines) {
    if (part.line.kind === "income") expectedIncome += part.counted;
    else if (part.line.kind === "spending") spent += part.counted;
    else committed += part.counted;
    remaining += part.remaining;
  }
  for (const { tx, amount } of loose) {
    if (tx.type === "income") expectedIncome += amount;
    else spent -= amount;
  }
  const carriedIn = input.carried
    .filter((c) => c.intoMonth === input.month)
    .reduce((sum, c) => sum + c.amount, 0);

  const first = withOpening(input.month, input.rules);
  const left =
    (first.opening ?? 0) + expectedIncome + carriedIn - committed - spent;
  const forecast = left - remaining;
  const days = daysLeft(input.range, today);
  const weekDays = daysLeftInWeek(input.range, today);
  const positive = forecast > 0 && days > 0;
  return {
    expectedIncome,
    carriedIn,
    committed,
    spent,
    beforePocketSpent,
    ...first,
    leftToSpend: left,
    forecast,
    perDay: positive ? Math.floor(forecast / days) : 0,
    leftThisWeek: positive ? Math.floor((forecast * weekDays) / days) : 0,
    daysLeft: days,
    daysLeftInWeek: weekDays,
  };
}

/**
 * Spending lines in plan order: planned (rollover carry and overrides
 * included) vs spent this month, and for weekly lines the week.
 *
 * The week is today's, Monday to Sunday, across budget months: its spending
 * is every row on the line dated in it, whichever month it counts for, and
 * its plan the weekly amount. For a month that doesn't hold today, the week
 * of the month's day nearest to today (its last day for a past month, its
 * first for a future one). The month's days are the line's own (`ownRange`).
 *
 * This month's extra (the override) shows on the week it was moved in only;
 * later and earlier weeks keep the weekly amount (patterns § The move-money
 * flow). That week is the Europe/Paris week of the override's `updatedAt`,
 * held inside the month's range the same way: an extra moved before the
 * month shows on its first week, one moved after it on its last.
 */
export function lineProgress(
  input: MonthInput,
  today: IsoDate,
): LineProgress[] {
  const pending = input.pendingTransfers;
  const live = liveInMonth(input);
  const purchased = purchasedLines(live);
  const spentByLine = new Map<string, Cents>();
  for (const tx of live) {
    if (tx.lineId === null) continue;
    spentByLine.set(
      tx.lineId,
      (spentByLine.get(tx.lineId) ?? 0) + spendingOf(tx, pending),
    );
  }
  const movedOn = new Map<string, IsoDate>();
  for (const o of input.overrides) {
    // The first match, as `planFor` reads the override.
    if (o.month !== input.month || movedOn.has(o.lineId)) continue;
    movedOn.set(o.lineId, parisDayOf(o.updatedAt));
  }

  return planFor(input.month, input)
    .filter((p) => p.line.kind === "spending")
    .map((p) => {
      const planned = p.planned + p.carried;
      const spent = spentByLine.get(p.line.id) ?? 0;
      const range = ownRange(p.line, input.month, input);
      const week = weekOf(nearestDay(range, today));
      const moved = movedOn.get(p.line.id);
      const movedThisWeek =
        moved !== undefined &&
        weekOf(nearestDay(range, moved)).start === week.start;
      return {
        lineId: p.line.id,
        month: input.month,
        planned,
        carried: p.carried,
        spent,
        over: Math.max(0, spent - planned),
        ...(isUndated(p.line) && { done: purchased.has(p.line.id) }),
        week:
          p.line.frequency === "weekly"
            ? weekProgress(
                p.line,
                movedThisWeek ? p.override : null,
                week,
                input.transactions,
                pending,
              )
            : null,
      };
    });
}

/** Today, or the range's day nearest to it. */
function nearestDay(range: DateRange, today: IsoDate): IsoDate {
  if (today < range.start) return range.start;
  if (today > range.end) return range.end;
  return today;
}

function weekProgress(
  line: Line,
  extra: Cents | null,
  week: DateRange,
  transactions: Transaction[],
  pending: PendingTransfer[],
): NonNullable<LineProgress["week"]> {
  let spent = 0;
  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.lineId !== line.id) continue;
    if (tx.date < week.start || tx.date > week.end) continue;
    spent += spendingOf(tx, pending);
  }
  const planned = Math.max(0, line.amount + (extra ?? 0));
  return {
    start: week.start,
    end: week.end,
    planned,
    spent,
    over: Math.max(0, spent - planned),
  };
}

/**
 * Dated lines' occurrences this month (income, bills, savings planned in the
 * month), by due date then plan order:
 *
 * - `settled`: a live row on the line counts for the month; `actual` is
 *   their net, `transactionId` the earliest of them;
 * - `skipped`: planned at 0 (_Pas ce mois-ci_) and not settled;
 * - `due`: the due date is today or past; `upcoming`: after today.
 *
 * `automatic` is the line's flag, except for an unsettled occurrence that
 * will never log itself: any row on the line for the month, live or deleted
 * (a deleted automatic entry), an archived line or a loan with less owed than planned.
 * It then shows _À valider_.
 */
export function dueItems(input: MonthInput, today: IsoDate): DueItem[] {
  const lines = linesById(input);
  const live = liveInMonth(input);
  const actuals = datedActuals(live, lines);
  const touched = touchedLines(input);
  const first = new Map<string, Transaction>();
  for (const tx of [...live].sort(byDateThenCreation)) {
    if (tx.lineId !== null && !first.has(tx.lineId)) first.set(tx.lineId, tx);
  }

  return datedPlan(input).map(({ line, planned, dueDate }) => {
    const actual = actuals.get(line.id);
    const base = {
      lineId: line.id,
      kind: line.kind,
      month: input.month,
      dueDate,
      planned,
    };
    if (actual !== undefined) {
      return {
        ...base,
        actual,
        status: "settled" as const,
        automatic: line.automatic,
        transactionId: first.get(line.id)?.id ?? null,
      };
    }
    return {
      ...base,
      actual: null,
      status: unsettledStatus(planned, dueDate, today),
      automatic: logsItself(line, touched, dueDate, planned, input),
      transactionId: null,
    };
  });
}

/**
 * The spending lines as Home shows them on today's budget month (`input`'s):
 * `lineProgress`, but a line whose account is in another month today shows
 * that month (`month` says which), in plan order.
 */
export function progressToday(
  input: MonthInput,
  today: IsoDate,
): LineProgress[] {
  if (!ownMonthAccounts(input.accounts)) return lineProgress(input, today);
  return monthsToday(input, today)
    .flatMap(({ month, lineIds }) =>
      lineProgress(inputOfMonth(input, month), today).filter((p) =>
        lineIds.has(p.lineId),
      ),
    )
    .sort(planOrder(input));
}

/**
 * The dated lines as Home shows them on today's budget month (`input`'s):
 * `dueItems`, but a line whose account is in another month today shows that
 * month's items, and keeps the budget month's while it is still to validate.
 * By due date, then plan order.
 */
export function dueToday(input: MonthInput, today: IsoDate): DueItem[] {
  if (!ownMonthAccounts(input.accounts)) return dueItems(input, today);
  const months = monthsToday(input, today);
  const ahead = new Set<string>(
    months.filter((m) => m.month > input.month).flatMap((m) => [...m.lineIds]),
  );
  const earlier = dueItems(input, today).filter(
    (d) => ahead.has(d.lineId) && d.status === "due",
  );
  const shown = months.flatMap(({ month, lineIds }) =>
    dueItems(inputOfMonth(input, month), today).filter((d) =>
      lineIds.has(d.lineId),
    ),
  );
  const order = planOrder(input);
  return [...earlier, ...shown].sort((a, b) =>
    a.dueDate === b.dueDate ? order(a, b) : a.dueDate < b.dueDate ? -1 : 1,
  );
}

/** The months the lines are in today, each with its lines. */
function monthsToday(
  input: MonthInput,
  today: IsoDate,
): { month: MonthKey; lineIds: Set<string> }[] {
  const months = new Map<MonthKey, Set<string>>();
  for (const line of input.lines) {
    const month = lineMonthOf(line, today, input);
    const ids = months.get(month);
    if (ids) ids.add(line.id);
    else months.set(month, new Set([line.id]));
  }
  return [...months].map(([month, lineIds]) => ({ month, lineIds }));
}

/** The same world, read for another month. */
export function inputOfMonth(input: MonthInput, month: MonthKey): MonthInput {
  if (month === input.month) return input;
  return { ...input, month, range: budgetMonthRange(month, input.rules) };
}

/** `planFor`'s order: group order, then line order; unknown groups last. Stable. */
export function planOrder(
  ctx: Pick<PlanContext, "groups" | "lines">,
): (a: { lineId: Id }, b: { lineId: Id }) => number {
  const groupRank = new Map(
    [...ctx.groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g, i) => [g.id, i]),
  );
  const lines = new Map(ctx.lines.map((l) => [l.id, l]));
  const key = (id: Id): [number, number] => {
    const line = lines.get(id);
    if (!line) return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
    return [
      groupRank.get(line.groupId) ?? Number.MAX_SAFE_INTEGER,
      line.sortOrder,
    ];
  };
  return (a, b) => {
    const [ga, sa] = key(a.lineId);
    const [gb, sb] = key(b.lineId);
    return ga - gb || sa - sb;
  };
}

/**
 * Automatic lines due by today with no entry this month, live or deleted (a
 * deleted one comes back as a due item, never re-logged silently): not
 * archived, planned above 0. By due date, then plan order.
 */
export function automaticToLog(
  input: MonthInput,
  today: IsoDate,
): AutomaticEntry[] {
  const touched = touchedLines(input);
  const potAccount = new Map(input.pots.map((p) => [p.id, p.accountId]));
  return datedPlan(input)
    .filter(
      ({ line, planned, dueDate }) =>
        planned > 0 &&
        dueDate <= today &&
        logsItself(line, touched, dueDate, planned, input),
    )
    .map(({ line, planned, dueDate }) => ({
      lineId: line.id,
      occurrenceMonth: input.month,
      date: dueDate,
      type: ENTRY_TYPE[line.kind as Exclude<Line["kind"], "spending">],
      amount: planned,
      accountId: line.defaultAccountId,
      toAccountId:
        line.kind === "savings" && line.potId !== null
          ? (potAccount.get(line.potId) ?? null)
          : null,
      toPotId: line.kind === "savings" ? line.potId : null,
      paidFromPotId: line.kind === "bill" ? line.paidFromPotId : null,
    }));
}

const ENTRY_TYPE = {
  bill: "expense",
  income: "income",
  savings: "transfer",
} as const satisfies Record<
  Exclude<Line["kind"], "spending">,
  AutomaticEntry["type"]
>;

/** The month's dated occurrences, by due date then plan order. */
function datedPlan(
  input: MonthInput,
): { line: Line; planned: Cents; dueDate: IsoDate }[] {
  const dated: { line: Line; planned: Cents; dueDate: IsoDate }[] = [];
  for (const p of planFor(input.month, input)) {
    if (p.line.kind === "spending" || p.dueDate === null) continue;
    dated.push({ line: p.line, planned: p.planned, dueDate: p.dueDate });
  }
  // Array.prototype.sort is stable: plan order stays within a day.
  return dated.sort((a, b) =>
    a.dueDate === b.dueDate ? 0 : a.dueDate < b.dueDate ? -1 : 1,
  );
}

function unsettledStatus(
  planned: Cents,
  dueDate: IsoDate,
  today: IsoDate,
): Exclude<DueItem["status"], "settled"> {
  if (planned === 0) return "skipped";
  return dueDate <= today ? "due" : "upcoming";
}

/**
 * Lines with any row for the month, live or deleted, those the first month's
 * opening holds included: deleted, such a payment is to come again, by hand.
 */
function touchedLines(input: MonthInput): Set<string> {
  const ids = new Set<string>();
  const { history: transactions = input.transactions } = input;
  for (const tx of rowsOfMonth({ ...input, transactions })) {
    if (tx.lineId !== null) ids.add(tx.lineId);
  }
  return ids;
}

/**
 * A standing order is for the planned amount. If less is owed, leave it
 * for review instead of inventing a smaller payment or an overpayment.
 * Check both today's debt and the debt on the due date: a later refund
 * must not backfill the months when nothing was owed.
 */
export function loanCoversPayment(
  input: Pick<PlanContext, "accounts" | "lines" | "transactions" | "history">,
  loanId: Id,
  dueDate: IsoDate,
  planned: number,
): boolean {
  const loan = input.accounts.find((a) => a.id === loanId && a.kind === "loan");
  if (!loan) return true;
  const history = input.history ?? input.transactions;
  return (
    loanRemaining(loan, history, input.lines) >= planned &&
    loanRemaining(
      loan,
      history.filter((tx) => tx.date <= dueDate),
      input.lines,
    ) >= planned
  );
}

/** Whether an unsettled occurrence will log itself. */
function logsItself(
  line: Line,
  touched: Set<string>,
  dueDate: IsoDate,
  planned: number,
  input: MonthInput,
): boolean {
  return (
    line.automatic &&
    line.archivedAt === null &&
    !touched.has(line.id) &&
    (line.loanAccountId === null ||
      loanCoversPayment(input, line.loanAccountId, dueDate, planned))
  );
}

function byDateThenCreation(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Whether _Abonnements_ still holds the line in the month: a bill with
 * _Abonnement_ on, not archived, its last month (`lastMonthOf`: its stored
 * end, or later when a change of its account's day moved its last payment)
 * not passed. The response, the rows and the note all read it, so the page
 * lists what `subscriptionTotals` counts.
 */
export function subscriptionRuns(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  if (line.kind !== "bill" || !line.subscription) return false;
  if (line.archivedAt !== null) return false;
  const last = lastMonthOf(line, ctx);
  return last === null || last >= month;
}

/**
 * Subscription lines (active bills with _Abonnement_ on; archived ones out):
 * _par an_ = Σ amount × occurrences in the 12 months from `month` (an ended
 * line counts none, one ending or starting within them only its own),
 * _par mois_ = round(par an ÷ 12). Overrides are ignored: the totals describe
 * the usual cost (subscriptions.md § Data). So does a month that a change of
 * the account's day left without the line's (`dayLeftOut`): the 12 months run
 * one further, and a year is still 12 payments.
 */
export function subscriptionTotals(
  lines: Line[],
  month: MonthKey,
  ctx: PlanContext,
): { monthly: Cents; yearly: Cents } {
  let yearly = 0;
  for (const line of lines) {
    if (line.kind !== "bill" || !line.subscription) continue;
    if (line.archivedAt !== null) continue;
    let months = 12;
    for (let i = 0; i < months; i += 1) {
      const at = addMonths(month, i);
      if (dayLeftOut(line, at, ctx)) months += 1;
      else if (scheduledIn(line, at, ctx)) yearly += line.amount;
    }
  }
  return { monthly: Math.round(yearly / 12), yearly };
}

/**
 * _Prendre sur une autre ligne_: the overrides to write for the input's
 * month, the source first. A monthly line gets its new planned amount (the
 * month's override, else its amount, ∓ the amount); a weekly line an extra on
 * top of its month base, `weeklyBase` (the existing extra ∓ the amount), its weekly
 * amount untouched. `to` is null for a short month: only the source's
 * override is written.
 *
 * Throws a RangeError for an amount that isn't positive whole cents, a move
 * to the line itself, or one that would plan the source below 0 (callers cap
 * the amount at the source's room from `moveSources`), and an Error for a
 * line not in the input.
 */
export function moveMoney(
  input: MonthInput,
  from: Id,
  to: Id | null,
  amount: Cents,
): LineOverrideChange[] {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new RangeError(`A move must be positive whole cents, got ${amount}`);
  }
  if (from === to) throw new RangeError("A line can't take from itself");
  const changes = [shifted(input, lineIn(input, from), -amount)];
  if (to !== null) changes.push(shifted(input, lineIn(input, to), amount));
  return changes;
}

function lineIn(input: MonthInput, id: Id): Line {
  const line = input.lines.find((l) => l.id === id);
  if (!line) throw new Error(`No line ${id} in the month's input`);
  return line;
}

/** The line's override for the input's month after adding `delta` to its plan. */
function shifted(
  input: MonthInput,
  line: Line,
  delta: Cents,
): LineOverrideChange {
  const { month } = input;
  const existing =
    input.overrides.find((o) => o.lineId === line.id && o.month === month)
      ?.amount ?? null;
  let amount: Cents;
  let plannedAfter: Cents;
  if (line.frequency === "weekly") {
    amount = (existing ?? 0) + delta;
    const base = plannedIn(line, month, input)
      ? weeklyBase(line, countedRange(line, month, input))
      : 0;
    plannedAfter = base + amount;
  } else {
    amount = plannedAmount(line, month, input) + delta;
    plannedAfter = amount;
  }
  if (plannedAfter < 0) {
    throw new RangeError(
      `Moving ${-delta} would plan ${line.id} below 0 in ${month}`,
    );
  }
  return { lineId: line.id, month, amount };
}

/**
 * The lines money can be taken from for `target` this month (patterns.md §
 * The move-money flow):
 *
 * - spending: lines with room, never the target, largest room first (plan
 *   order on ties). Room = `lineRoom` (planned − spent, carry included), at most the
 *   line's own plan: a rollover carry stays in the pool, since the override
 *   can't go below 0;
 * - savings: unsettled savings lines planned above 0 this month, in plan
 *   order, their room the planned amount;
 * - bills never, nor archived lines.
 *
 * `target.lineId` null is the short month itself: the same sources, since
 * _Reste à dépenser_ rises by whatever a line with room or an unsettled
 * saving gives up. The amount plays no part: each source says its full room.
 *
 * `preselected` is the source with the most room (spending first on a tie),
 * null when there is none.
 */
export function moveSources(
  input: MonthInput,
  today: IsoDate,
  target: { lineId: Id | null; amount: Cents },
): MoveSources {
  const archived = new Set(
    input.lines.filter((l) => l.archivedAt !== null).map((l) => l.id),
  );
  const spending = lineProgress(input, today)
    .filter((p) => p.lineId !== target.lineId && !archived.has(p.lineId))
    .map((p) => ({
      lineId: p.lineId,
      room: Math.min(lineRoom(p), p.planned - p.carried),
    }))
    .filter((s) => s.room > 0)
    .sort((a, b) => b.room - a.room);

  const settled = datedActuals(liveInMonth(input), linesById(input));
  const savings = planFor(input.month, input)
    .filter(
      (p) =>
        p.line.kind === "savings" &&
        p.line.id !== target.lineId &&
        p.line.archivedAt === null &&
        p.planned > 0 &&
        !settled.has(p.line.id),
    )
    .map((p) => ({ lineId: p.line.id, room: p.planned }));

  let best: { lineId: Id; room: Cents } | null = null;
  for (const source of [...spending, ...savings]) {
    if (best === null || source.room > best.room) best = source;
  }
  return { spending, savings, preselected: best?.lineId ?? null };
}
