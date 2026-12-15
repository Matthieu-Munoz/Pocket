// An account's own month, changed (owner round 3, design §4; Task M3):
// `account.monthStart` writes the account's dated setting
// (`changeAccountStart`) and places its open rows again (`placeAgain`), all
// in one transaction of the store.
//
// No undo: going back is a change like any other, from the month it is made
// in. The same day it gives every row and amount its month again, save when
// the budget's first month had started earlier (its days would belong to no
// month, so the change waits for the next one), and a month chosen by hand
// that happens to be the one the new day gives reads as Pocket's own. A
// screen offers no _Annuler_ after it.
import type { Account } from "../domain/accounts";
import { DATED_LINE_KINDS, type Line } from "../domain/lines";
import {
  diffDays,
  type Id,
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import {
  changeAccountStart,
  countedMonthOf,
  firstRuleMonth,
  lineRules,
  type RowContext,
  rowRules,
} from "../engine/account-months";
import { countsForMonth } from "../engine/balances";
import { addMonths, startDayFor } from "../engine/calendar";
import { occursIn, plannedIn } from "../engine/schedule";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import {
  closedMonthsOf,
  ledgerCalendar,
  ledgerPendingTransfers,
  transactionRowOf,
} from "./late-changes";
import {
  ledgerOutcome,
  ledgerRequireRules,
  ledgerRefuse as refuse,
  rowWrite,
} from "./transactions";
import type { CommandContext, CommandHandlers, RecordWrite } from "./types";

type TxRow = DataOf<"transaction">;

// ---- a dated line's payments ----

/** A bill, an income or a savings line with one payment each month. */
type MonthlyLine = Line & { dueDay: number };
const isMonthly = (line: Line | undefined): line is MonthlyLine =>
  line !== undefined &&
  line.frequency === "monthly" &&
  line.dueDay !== null &&
  DATED_LINE_KINDS.includes(line.kind);

/** The line's day in a calendar month: what tells one payment from another. */
function dayIn(line: MonthlyLine, calendarMonth: MonthKey): IsoDate {
  const [y, m] = parseMonthKey(calendarMonth);
  return makeIsoDate(y, m, Math.min(line.dueDay, lastDayOfMonth(y, m)));
}

/** The calendar month whose day the line plans in budget month `month` (as `dueDate`). */
function paymentOf(
  line: MonthlyLine,
  month: MonthKey,
  ctx: RowContext,
): MonthKey {
  return line.dueDay < startDayFor(month, lineRules(line, ctx))
    ? addMonths(month, 1)
    : month;
}

/** The budget month that holds the line's day of that calendar month. */
function monthHolding(
  line: MonthlyLine,
  payment: MonthKey,
  ctx: RowContext,
): MonthKey {
  return line.dueDay < startDayFor(payment, lineRules(line, ctx))
    ? addMonths(payment, -1)
    : payment;
}

/** Whether the schedule plans the line in the month, archived since or not. */
const plans = (line: Line, month: MonthKey, ctx: RowContext) =>
  plannedIn({ ...line, archivedAt: null }, month, ctx);

/**
 * The month of the same payment in the new calendar, for a line with an end:
 * payment for payment, so a purchase in 4 keeps its 4.
 */
function sameRank(
  before: MonthlyLine,
  after: MonthlyLine,
  month: MonthKey,
  from: RowContext,
  to: RowContext,
): MonthKey {
  let rank = 0;
  for (let k = before.startMonth; k <= month; k = addMonths(k, 1)) {
    if (plans(before, k, from)) rank += 1;
  }
  const last = addMonths(month, 2);
  for (let k = after.startMonth; k <= last; k = addMonths(k, 1)) {
    if (plans(after, k, to)) rank -= 1;
    if (rank === 0) return k;
  }
  return month;
}

/**
 * The month that plans, under `to`, the payment a row of `month` made. A row
 * on a monthly line settles that month's payment, whatever its own date (paid
 * early, validated late) and however its month was chosen, so it follows the
 * payment: in its old month, the same payment would come due again in the
 * next one. A month the new day stretches over two of the line's days keeps
 * both rows (it plans the first).
 */
function followPayment(
  row: { month: MonthKey; date: IsoDate },
  before: MonthlyLine,
  after: MonthlyLine,
  from: RowContext,
  to: RowContext,
  paid: (month: MonthKey) => boolean,
): MonthKey {
  const { month, date } = row;
  if (after.endMonth !== null) return sameRank(before, after, month, from, to);
  const nearer = (a: MonthKey, b: MonthKey) =>
    Math.abs(diffDays(dayIn(before, a), date)) <
    Math.abs(diffDays(dayIn(before, b), date));
  let payment = paymentOf(before, month, from);
  // A stretched month holds the next payment's day too: the row's date tells.
  const next = addMonths(month, 1);
  if (
    payment === month &&
    monthHolding(before, next, from) === month &&
    nearer(next, payment)
  ) {
    payment = next;
  }
  const target = monthHolding(after, payment, to);
  // Received near the day the month now plans, and nothing had paid that day:
  // the vouchers of 2 December, logged for the first month, due 2 January.
  const planned = paymentOf(after, month, to);
  if (
    target > month &&
    planned < payment &&
    plans(after, month, to) &&
    nearer(planned, payment) &&
    !(
      paymentOf(before, addMonths(month, -1), from) === planned &&
      paid(addMonths(month, -1))
    )
  ) {
    return month;
  }
  return target;
}

// ---- rows and amounts, placed again ----

/**
 * The open rows whose month Pocket gave, in the month the new calendars give
 * (`before` → `after`: an account's day changed, or a line's account).
 *
 * - A row on a monthly dated line follows the payment it settles
 *   (`followPayment`), and so do the amounts set for one month (an override,
 *   _Pas ce mois-ci_ included). A one-off, a yearly line or one every few
 *   months keeps its month, which still plans it.
 * - Any other row moves when its month is the one its date gave
 *   (`countsForMonth`); one chosen by hand stays. (On a monthly line, a month
 *   chosen by hand says which payment it is: it follows as above.)
 * - A before-Pocket row stays, unless its month no longer plans the payment
 *   it settles.
 * - Nothing goes into, out of or within a closed month, or a month before
 *   the budget's first: a row there whose month was never stored gets it
 *   written, so the new calendar can't move it.
 *
 * Soft-deleted rows follow too (a deleted automatic entry stays deleted in
 * the month its payment moves to). Ids and `occurrenceMonth` don't change;
 * an undone repay takes its expense's month.
 */
export function placeAgain(
  state: LocalState,
  before: RowContext,
  after: RowContext,
  ctx: CommandContext,
): RecordWrite[] {
  // Before setup's start day there is no month.
  if (before.rules.length === 0) return [];
  const first = firstRuleMonth(before.rules);
  const closed = new Set(closedMonthsOf(state));
  const isOpen = (month: MonthKey) => month >= first && !closed.has(month);
  const linesBefore = new Map(before.lines.map((l) => [l.id, l]));
  const linesAfter = new Map(after.lines.map((l) => [l.id, l]));

  const rows = state.records("transaction").flatMap((r) => {
    const row = transactionRowOf(r);
    return row ? [row] : [];
  });
  const paid = new Set(
    rows
      .filter((t) => t.deletedAt === null && t.lineId !== null)
      .map((t) => `${t.lineId}:${countedMonthOf(t, before)}`),
  );

  const writes: RecordWrite[] = [];
  for (const row of rows) {
    if (rowRules(row, before) === rowRules(row, after)) continue;
    const month = countedMonthOf(row, before);
    const byDate = (c: RowContext) =>
      countsForMonth({ ...row, countsFor: null, tags: [] }, c.lines, c);
    const lineBefore = linesBefore.get(row.lineId as Id);
    const lineAfter = linesAfter.get(row.lineId as Id);

    let target = month;
    if (
      isMonthly(lineBefore) &&
      isMonthly(lineAfter) &&
      plans(lineBefore, month, before)
    ) {
      const stays =
        row.beforePocket && month === first && plans(lineAfter, month, after);
      if (!stays) {
        target = followPayment(
          // An automatic entry is stamped with the day it was due.
          {
            month,
            date:
              row.source === "automatic"
                ? (row.createdAt.slice(0, 10) as IsoDate)
                : row.date,
          },
          lineBefore,
          lineAfter,
          before,
          after,
          (m) => paid.has(`${row.lineId}:${m}`),
        );
        if (keepsArchived(lineAfter, month, target, after)) target = month;
      }
    } else if (
      !row.beforePocket &&
      month === byDate(before) &&
      !(lineAfter && keepsItsMonth(lineAfter, month))
    ) {
      target = byDate(after);
    }
    if (!isOpen(month) || !isOpen(target)) target = month;
    // A stored month that stays, or one never stored that still reads right.
    if (target === countedMonthOf(row, after)) continue;
    writes.push(
      rowWrite("transaction", {
        ...row,
        countsFor: target,
        updatedAt: ctx.now,
      }),
      ...repayWrites(state, row, target, ctx),
    );
  }
  for (const line of after.lines) {
    const old = linesBefore.get(line.id);
    if (!isMonthly(old) || !isMonthly(line)) continue;
    if (lineRules(old, before) === lineRules(line, after)) continue;
    writes.push(
      ...overrideWrites(state, old, line, before, after, isOpen, ctx),
    );
  }
  return writes;
}

/**
 * A line archived before the later month began isn't planned there: the
 * month cut short still plans the payment, on its last day.
 */
const keepsArchived = (
  line: Line,
  month: MonthKey,
  target: MonthKey,
  ctx: RowContext,
) =>
  target > month &&
  !plannedIn(line, target, ctx) &&
  plannedIn(line, month, ctx);

/** A dated line that doesn't come every month, in a month that plans it: the payment is the month's. */
const keepsItsMonth = (line: Line, month: MonthKey) =>
  line.dueDay !== null &&
  line.frequency !== "monthly" &&
  DATED_LINE_KINDS.includes(line.kind) &&
  occursIn(line, month);

/** The expense's undone repay, for its new month (as an upsert would write it). */
function repayWrites(
  state: LocalState,
  row: TxRow,
  month: MonthKey,
  ctx: CommandContext,
): RecordWrite[] {
  if (row.paidFromPotId === null) return [];
  return ledgerPendingTransfers(state)
    .filter(
      (p) =>
        p.sourceTransactionId === row.id &&
        p.kind === "potRepay" &&
        p.deletedAt === null &&
        p.doneAt === null &&
        p.sourceMonth !== month,
    )
    .map((p) =>
      rowWrite("pendingTransfer", {
        ...p,
        sourceMonth: month,
        updatedAt: ctx.now,
      }),
    );
}

/**
 * A monthly line's amounts for one month, each with its payment: the rent of
 * 3 January skipped stays skipped, whichever month it is in. The amount of a
 * payment no month plans any more goes.
 */
function overrideWrites(
  state: LocalState,
  before: MonthlyLine,
  after: MonthlyLine,
  from: RowContext,
  to: RowContext,
  isOpen: (month: MonthKey) => boolean,
  ctx: CommandContext,
): RecordWrite[] {
  const stored = state
    .all("lineOverride")
    .filter((o) => o.lineId === after.id && isOpen(o.month));
  if (stored.length === 0) return [];
  const amounts = new Map<MonthKey, number>();
  for (const o of stored) {
    if (!plans(before, o.month, from)) {
      if (!amounts.has(o.month)) amounts.set(o.month, o.amount);
      continue;
    }
    const payment = paymentOf(before, o.month, from);
    let target =
      after.endMonth !== null
        ? sameRank(before, after, o.month, from, to)
        : monthHolding(after, payment, to);
    // As for the rows: it stays where its payment can't follow.
    const stays = !isOpen(target) || keepsArchived(after, o.month, target, to);
    if (stays) target = o.month;
    const planned =
      stays ||
      after.endMonth !== null ||
      paymentOf(after, target, to) === payment;
    if (planned) amounts.set(target, o.amount);
  }
  const byMonth = new Map(stored.map((o) => [o.month, o]));
  const months = [...new Set([...byMonth.keys(), ...amounts.keys()])].sort();
  return months.flatMap((month): RecordWrite[] => {
    const old = byMonth.get(month);
    const amount = amounts.get(month);
    if (amount === undefined) {
      return old ? [{ kind: "lineOverride", id: old.id, data: null }] : [];
    }
    if (old?.amount === amount) return [];
    const id = old?.id ?? idFor("lineOverride", [after.id, month]);
    const data: DataOf<"lineOverride"> = {
      id,
      createdAt: old?.createdAt ?? ctx.now,
      updatedAt: ctx.now,
      lineId: after.id,
      month,
      amount,
    };
    return [{ kind: "lineOverride", id, data }];
  });
}

// ---- the command ----

export const accountMonthCommands: CommandHandlers<"account.monthStart"> = {
  /** Refuses a loan (it pays nothing). The day already set writes nothing. */
  "account.monthStart": (state, { id, body }, ctx) =>
    ledgerOutcome(() => {
      const account = state.get("account", id);
      if (!account) throw refuse.notFound();
      if (account.kind === "loan") throw refuse.invalid();
      const base = ledgerRequireRules(state);
      const monthStart = changeAccountStart({
        monthStart: account.monthStart,
        base,
        closed: new Set(closedMonthsOf(state)),
        today: ctx.today,
        startDay: body.startDay,
      });
      if (monthStart === account.monthStart) {
        return { writes: [], result: account, notes: [] };
      }
      const row: Account = { ...account, monthStart, updatedAt: ctx.now };
      const before = ledgerCalendar(state, base);
      const accounts = before.accounts.map((a) => (a.id === id ? row : a));
      return {
        writes: [
          { kind: "account", id, data: row },
          ...placeAgain(state, before, { ...before, accounts }, ctx),
        ],
        result: row,
        notes: [],
      };
    }),
};
