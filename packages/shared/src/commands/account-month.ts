// An account's own month, changed (owner round 3, design §4; Task M3):
// `account.monthStart` writes the account's dated setting
// (`changeAccountStart`) and places its open rows again (`placeAgain`), all
// in one transaction of the store.
//
// No undo: going back is a change like any other, from the month it is made
// in. The same day it gives every row and amount its month again, save that a
// month chosen by hand that happens to be the one the new day gives reads as
// Pocket's own. A bill
// typed by hand some days late also goes to the month that plans the day it
// paid. A screen offers no _Annuler_ after it.
import type { Account } from "../domain/accounts";
import {
  DATED_LINE_KINDS,
  type Line,
  type LineOverride,
} from "../domain/lines";
import {
  diffDays,
  type Id,
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  monthOf,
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
import { withoutStart } from "../engine/first-month";
import {
  instalmentMonths,
  occursIn,
  paymentOverrides,
  plannedIn,
} from "../engine/schedule";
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
 * The day an automatic entry was due: the midnight it is stamped with
 * (`materializeAutomatic`), whatever its date was changed to. Null for any
 * other row, and for one the server logged before the local store: it is
 * stamped with the moment it was logged.
 */
export function entryDueOf(
  row: Pick<TxRow, "source" | "createdAt">,
): IsoDate | null {
  return row.source === "automatic" && row.createdAt.endsWith("T00:00:00.000Z")
    ? (row.createdAt.slice(0, 10) as IsoDate)
    : null;
}

/** A row on a monthly line, as `settledBy` reads it. */
type PaidRow = {
  month: MonthKey;
  date: IsoDate;
  /** Typed by the person: not an automatic entry, nor a validated due item. */
  typed: boolean;
  /** Its month isn't the one its date gives: the person chose it. */
  chosen: boolean;
};

/**
 * The payment (the calendar month of the line's day) a row settles.
 *
 * - An automatic entry or a validated item: the one its month planned,
 *   whatever its own date (paid early, validated late).
 * - A row typed by hand: the one its date is nearest to. When that isn't its
 *   month's and Pocket placed it, the nearest may be paid already by a row of
 *   an earlier month (`paidBefore`): it is then its month's, paid early. A month
 *   chosen by hand says what it says.
 */
function settledBy(
  row: PaidRow,
  line: MonthlyLine,
  from: RowContext,
  paidBefore: (payment: MonthKey) => boolean,
): MonthKey {
  const { month, date } = row;
  const nearer = nearerTo(line, date);
  let planned = paymentOf(line, month, from);
  // A stretched month holds the next payment's day too: the row's date tells.
  const next = addMonths(month, 1);
  if (
    planned === month &&
    monthHolding(line, next, from) === month &&
    nearer(next, planned)
  ) {
    planned = next;
  }
  if (!row.typed) return planned;
  let nearest = planned;
  for (const k of [-1, 0, 1]) {
    const payment = addMonths(monthOf(date), k);
    if (nearer(payment, nearest)) nearest = payment;
  }
  return !row.chosen && paidBefore(nearest) ? planned : nearest;
}

/** Whether the line's day in `a` is nearer to the date than its day in `b`. */
const nearerTo =
  (line: MonthlyLine, date: IsoDate) => (a: MonthKey, b: MonthKey) =>
    Math.abs(diffDays(dayIn(line, a), date)) <
    Math.abs(diffDays(dayIn(line, b), date));

/**
 * The month, under `to`, of a row of `month` that settles the given payment: the
 * one that plans it now, or the same payment would come due again there. A month
 * the new day stretches over two of the line's days keeps both rows (it plans
 * the first).
 *
 * A row typed by hand that settles another payment than its month planned
 * stays: its month is the person's, or already the one its date gives.
 */
function followPayment(
  row: PaidRow,
  payment: MonthKey,
  before: MonthlyLine,
  after: MonthlyLine,
  from: RowContext,
  to: RowContext,
  paidBefore: (payment: MonthKey) => boolean,
): MonthKey {
  const { month, date, typed } = row;
  // A purchase in 4 counts its payments: the date doesn't say which.
  const counted = after.instalmentCount !== null;
  if (typed && !counted) {
    const own =
      payment === paymentOf(before, month, from) ||
      monthHolding(before, payment, from) === month;
    if (!own) return month;
  }
  if (after.endMonth !== null) return sameRank(before, after, month, from, to);
  const target = monthHolding(after, payment, to);
  // Received near the day the month now plans, and nothing had paid that day:
  // the vouchers of 2 December, logged for the first month, due 2 January.
  const planned = paymentOf(after, month, to);
  if (
    target > month &&
    planned < payment &&
    plans(after, month, to) &&
    nearerTo(before, date)(planned, payment) &&
    !paidBefore(planned)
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
 *   (`settledBy`, `followPayment`), and so do the amounts set for one month
 *   (an override, _Pas ce mois-ci_ included). A one-off, a yearly line or one
 *   every few months keeps its month, which still plans it.
 * - Any other row moves when its month is the one its date gave
 *   (`countsForMonth`); one chosen by hand stays. On a monthly line it stays
 *   too, unless it is dated near the very payment its month planned: that
 *   payment would come due again without it.
 * - A before-Pocket row stays, unless its month no longer plans the payment
 *   it settles.
 * - Nothing goes into, out of or within a closed month, or a month before
 *   the budget's first: a row there whose month was never stored gets it
 *   written, so the new calendar can't move it.
 * - Save the days the account's first month gains or gives back
 *   (`acrossFirstMonth`): décembre from the 2nd takes the rows of 2 to
 *   4 December in, and from the 5th again lets them go.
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
  // A payment the first month's opening holds keeps its month like any other.
  const rules = withoutStart(before.rules);
  if (rules !== before.rules) {
    return placeAgain(
      state,
      { ...before, rules },
      { ...after, rules: withoutStart(after.rules) },
      ctx,
    );
  }
  const first = firstRuleMonth(before.rules);
  const closed = new Set(closedMonthsOf(state));
  const isOpen = (month: MonthKey) => month >= first && !closed.has(month);
  const linesBefore = new Map(before.lines.map((l) => [l.id, l]));
  const linesAfter = new Map(after.lines.map((l) => [l.id, l]));

  const rows = state.records("transaction").flatMap((r) => {
    const row = transactionRowOf(r);
    return row ? [row] : [];
  });
  // In month order: a row may depend on what the earlier months' rows paid.
  const ordered = rows
    .map((row) => ({ row, month: countedMonthOf(row, before) }))
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  // The first month whose live rows paid each payment, `lineId:payment`.
  const paidIn = new Map<string, MonthKey>();

  const writes: RecordWrite[] = [];
  for (const { row, month } of ordered) {
    if (rowRules(row, before) === rowRules(row, after)) continue;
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
      const paidBefore = (payment: MonthKey) =>
        (paidIn.get(`${row.lineId}:${payment}`) ?? month) < month;
      const paidRow: PaidRow = {
        month,
        date: entryDueOf(row) ?? row.date,
        typed: row.source === "manual",
        chosen: month !== byDate(before),
      };
      const payment = settledBy(paidRow, lineBefore, before, paidBefore);
      const key = `${row.lineId}:${payment}`;
      if (row.deletedAt === null && !paidIn.has(key)) paidIn.set(key, month);
      const stays =
        row.beforePocket && month === first && plans(lineAfter, month, after);
      if (!stays) {
        target = followPayment(
          paidRow,
          payment,
          lineBefore,
          lineAfter,
          before,
          after,
          paidBefore,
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
    const across = acrossFirstMonth(
      row,
      lineAfter,
      month,
      first,
      before,
      after,
    );
    if (across !== null && !closed.has(month) && !closed.has(across)) {
      target = across;
    } else if (!isOpen(month) || !isOpen(target)) target = month;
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
 * The month of a row dated in the days the budget's first month gains on an
 * account that starts it earlier (2 to 4 December), or gives back when it
 * starts later again; null for any other row. Its date decides, whatever its
 * line, unless it is a before-Pocket row, or its month isn't the one its date
 * gave: the person chose it.
 *
 * Out of the first month, an automatic entry goes by the day it was due, and
 * an item validated for a month of Pocket stays: it settles that month,
 * however early it was paid (the vouchers of 2 December, due 2 January). So
 * does a payment, logged or typed, of a bill that isn't paid every month for
 * good (`countsItsPayments`) and that the first month still plans: it would
 * be logged, or due, once more.
 */
function acrossFirstMonth(
  row: TxRow,
  line: Line | undefined,
  month: MonthKey,
  first: MonthKey,
  before: RowContext,
  after: RowContext,
): MonthKey | null {
  if (row.beforePocket) return null;
  const due = entryDueOf(row);
  const dated = { ...row, date: due ?? row.date, countsFor: null, tags: [] };
  if (month !== countedMonthOf(dated, before)) return null;
  if (month < first) {
    const target = countedMonthOf(dated, after);
    return target >= first ? target : null;
  }
  const settles = due === null && (row.occurrenceMonth ?? "") >= first;
  if (month !== first || settles) return null;
  if (line && countsItsPayments(line)) {
    if (due !== null || plannedIn(line, first, after)) return null;
  }
  // As the form gives it: a few days before the line's day, it stays.
  const target = countsForMonth(dated, after.lines, after);
  return target < first ? target : null;
}

/**
 * A dated line whose payments are counted: a one-off, a yearly line, one every
 * few months, or a monthly one with an end (a purchase in 4).
 */
export const countsItsPayments = (line: Line) =>
  line.dueDay !== null &&
  DATED_LINE_KINDS.includes(line.kind) &&
  (line.frequency !== "monthly" || line.endMonth !== null);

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
export function repayWrites(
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
  // The key stays stable across a calendar move, including a manual
  // exception made before that move. Otherwise a single push can deliver
  // only tombstones and a receiver will stamp the base amount too early.
  if (after.instalmentOverrideIds && after.instalmentCount) {
    const original = instalmentMonths(before, from);
    const shifted = instalmentMonths(after, to);
    // A competing day change can slide a ranked payment under a manual
    // month. Returning to the original calendar must reveal both amounts.
    // Never assign the displaced payment's rank to the manual month too.
    const occupied = new Set(stored.map((o) => o.instalmentIndex));
    return stored.flatMap((o): RecordWrite[] => {
      if (o.instalmentIndex !== undefined) return [];
      const index = original.indexOf(o.month);
      const target = shifted[index];
      if (
        !target ||
        occupied.has(index) ||
        target === o.month ||
        !isOpen(target) ||
        keepsArchived(after, o.month, target, to)
      )
        return [];
      return [
        {
          kind: "lineOverride",
          id: o.id,
          data: {
            ...o,
            instalmentIndex: index,
            updatedAt: ctx.now,
          },
        },
      ];
    });
  }
  const amounts = new Map<MonthKey, LineOverride>();
  for (const o of stored) {
    if (!plans(before, o.month, from)) {
      if (!amounts.has(o.month)) amounts.set(o.month, o);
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
    if (planned) amounts.set(target, o);
  }
  // A stale calendar may leave two copies of a generated payment. Do not
  // collapse their keys and lose a competing amount on an account edit.
  if (
    amounts.size < stored.length &&
    stored.some((o) => o.instalmentIndex !== undefined)
  )
    return [];
  return placeOverrides(after.id, stored, amounts, ctx);
}

/** Before an individual edit, place the split rows a concurrent calendar change never saw. */
export function settleInstalmentOverrides(
  state: LocalState,
  ctx: CommandContext,
  id: Id,
  month: MonthKey,
): RecordWrite[] {
  const line = state.get("line", id);
  if (
    !line?.instalmentOverrideIds ||
    !line.instalmentCount ||
    line.frequency !== "monthly"
  )
    return [];
  const stored = state.all("lineOverride").filter((o) => o.lineId === id);
  const calendar = ledgerCalendar(state);
  if (!calendar.rules.length) return [];
  const transactions = state.all("transaction");
  const placed = paymentOverrides(line, stored, calendar, transactions);
  // Check original keys, including tombstones. An individual amount
  // may replace a custom row in a file predating payment indices.
  if (
    line.instalmentOverrideIds.some((key) => !state.record("lineOverride", key))
  )
    return [];
  if (placed.size === stored.length) {
    if (
      ![...placed].some(
        ([m, o]) => m !== o.month && (m === month || o.month === month),
      )
    )
      return [];
    return placeOverrides(id, stored, placed, ctx);
  }
  // With masked payments, move only the chain connected to the edit. A user-set
  // amount may mask a displaced payment. It must not prevent the visible
  // payment from moving into the edited key, or supply a stale Undo amount.
  const affected = new Set([month]);
  // A legacy exception has no index. When replacing it, retire the
  // displaced amount it masks too, or both keys will own the same index
  // and reversing the calendar can bring the old amount back.
  const months = instalmentMonths(line, calendar);
  for (const o of stored)
    if (o.instalmentIndex !== undefined && months[o.instalmentIndex] === month)
      affected.add(o.month);
  for (let size = 0; size !== affected.size; ) {
    size = affected.size;
    for (const [m, o] of placed)
      if (affected.has(m) || affected.has(o.month)) {
        affected.add(m);
        affected.add(o.month);
      }
  }
  return placeOverrides(
    id,
    stored.filter((o) => affected.has(o.month)),
    new Map([...placed].filter(([m]) => affected.has(m))),
    ctx,
  );
}

function placeOverrides(
  lineId: Id,
  stored: LineOverride[],
  amounts: Map<MonthKey, LineOverride>,
  ctx: CommandContext,
): RecordWrite[] {
  const byMonth = new Map(stored.map((o) => [o.month, o]));
  const months = [...new Set([...byMonth.keys(), ...amounts.keys()])].sort();
  return months.flatMap((month): RecordWrite[] => {
    const old = byMonth.get(month);
    const row = amounts.get(month);
    if (row === undefined) {
      return old ? [{ kind: "lineOverride", id: old.id, data: null }] : [];
    }
    const { amount, instalmentIndex, instalmentEdited } = row;
    if (
      old?.amount === amount &&
      old.instalmentIndex === instalmentIndex &&
      old.instalmentEdited === instalmentEdited
    )
      return [];
    const id = old?.id ?? idFor("lineOverride", [lineId, month]);
    const data: DataOf<"lineOverride"> = {
      id,
      createdAt: old?.createdAt ?? ctx.now,
      updatedAt: ctx.now,
      lineId,
      month,
      amount,
      ...(instalmentIndex === undefined ? {} : { instalmentIndex }),
      ...(instalmentEdited ? { instalmentEdited } : {}),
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
