// The weekly check-in (docs/spec/02-concepts.md#weekly-check-in,
// docs/design/screens/weekly-check-in.md). Implemented in Phase 6
// (engine-checkin).
import type { CheckInBanner } from "../api/months";
import type { CheckIn } from "../domain/habits";
import type { Line } from "../domain/lines";
import type { CarriedEntry } from "../domain/months";
import {
  addDays,
  type Cents,
  type Id,
  type IsoDate,
  isoWeekday,
  type MonthKey,
  POCKET_TIME_ZONE,
  todayIn,
} from "../domain/primitives";
import type { Reminders } from "../domain/settings";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import {
  accountRules,
  type CalendarContext,
  lineRules,
  ownMonthAccounts,
  ownRange,
} from "./account-months";
import { accountBalance } from "./balances";
import { addMonths, budgetMonthOf, type DateRange, weekOf } from "./calendar";
import { firstMonthOf } from "./first-month";
import { dueItems, leftToSpend, planOrder } from "./month";
import { parisDayOf } from "./paris-day";
import { potCovered } from "./pots";
import { planFor } from "./schedule";
import type { DueItem, MonthInput, WeekReview } from "./types";

/**
 * The week's spending, weekly lines, hors plan to tidy, next week's due items,
 * the month in one line and the balance check. `input` is the budget month
 * `today` falls in; `others` the inputs of the other months the review
 * reaches (`checkInMonths`: Phase 6 plan, K1, a week straddling two budget
 * months; Phase 7, F1, a Monday opening a budget month; owner round 3, an
 * account in another month). The months the week meets give its weekly
 * lines; a line on an account with its own month reads its own dates.
 *
 * - Rows: every month's transactions, by id once. They must hold the
 *   reviewed week's rows (`loadMonthInput` holds the week nearest today; a
 *   caller reviewing another week adds its rows).
 * - `spent`: expenses − refunds dated in the week, on spending lines and hors
 *   plan, less what a pot pays (`potCovered`), whichever budget month they
 *   count for; before-Pocket entries and rows dated before the setup day
 *   never count.
 * - `weeklyLines`: weekly spending lines occurring in a budget month the week
 *   touches, in plan order: the weekly amount, plus the month's extra when it
 *   was moved in this week (as `lineProgress`), vs the week's spending on it.
 * - `unplanned`: live hors plan expenses (no line) dated in the week, by date.
 * - `dueNextWeek`: dated lines due Monday to Sunday after the week, not
 *   settled nor skipped, from every month given; by due date, plan order.
 * - `balanceCheck`: the first open current account (`sortOrder`), its balance
 *   over the rows given (`accountBalance`; `history` with a first month's
 *   start, whose months leave rows out). The engine has no settings: a
 *   caller whose rows aren't the account's whole history, or whose default
 *   account isn't that one, replaces it.
 * - `monthReminder`: `leftToSpend(input, today)`, the month's last day.
 * - `lateChanges`: `lateChange` carried entries whose `updatedAt` (Paris day)
 *   falls in the week.
 * - `straddle`: each budget month's part of the week, when it has two.
 * - `firstWeek`: the setup day when it falls in the week. The engine reads it
 *   as the earliest account `startingDate` (setup's _Tes comptes
 *   aujourd’hui_ sets it).
 * - `doneAt`: always null; the caller fills it from `check_ins`.
 */
export function weekReview(
  input: MonthInput,
  week: DateRange,
  today: IsoDate,
  ...others: (MonthInput | undefined)[]
): WeekReview {
  const { months, rows, pending, lines, inWeek, firstWeek } = weekRows(
    input,
    week,
    others,
  );

  let spent = 0;
  for (const tx of inWeek) {
    const line = tx.lineId === null ? undefined : lines.get(tx.lineId);
    if (line && line.kind !== "spending") continue;
    spent += spendingOf(tx, pending);
  }

  // Left out of the plan on purpose (D14): not asked about again.
  const kept = new Set<string>(months.flatMap((m) => m.unplannedKept ?? []));
  const unplanned = inWeek
    .filter(
      (tx) => tx.type === "expense" && tx.lineId === null && !kept.has(tx.id),
    )
    .sort(byDateThenCreation);

  const balanceCheck = balanceOf(
    input,
    input.history
      ? uniqueById(months.flatMap((m) => m.history ?? m.transactions))
      : rows,
  );
  const figures = leftToSpend(input, today);

  return {
    week: { start: week.start, end: week.end },
    weeklyLines: weeklyLines(months, week, inWeek, pending),
    spent,
    unplanned,
    dueNextWeek: dueNextWeek(months, week, today),
    balanceCheck,
    monthReminder: {
      month: input.month,
      leftToSpend: figures.leftToSpend,
      forecast: figures.forecast,
      perDay: figures.perDay,
      monthEnd: input.range.end,
    },
    lateChanges: lateChanges(months, week),
    straddle: straddleOf(week, input),
    firstWeek,
    doneAt: null,
  };
}

/**
 * The months a review of `week` reads besides today's budget month, in order:
 * the week's own when it starts before it, the following one when the week or
 * the next one reaches it, and every other month an account with a month of
 * its own is in between the week's Monday and the next week's Sunday.
 */
/** The months a week reaches and its rows (`weekReview`'s reading). */
function weekRows(
  input: MonthInput,
  week: DateRange,
  others: (MonthInput | undefined)[],
) {
  const months = [input];
  for (const m of others) {
    if (m && !months.some((x) => x.month === m.month)) months.push(m);
  }
  // Today's month, then the others in order.
  months.sort((a, b) =>
    a === input ? -1 : b === input ? 1 : a.month < b.month ? -1 : 1,
  );
  const rows = uniqueById(months.flatMap((m) => m.transactions));
  const pending = uniqueById(months.flatMap((m) => m.pendingTransfers));
  const lines = new Map<string, Line>();
  for (const m of months) for (const l of m.lines) lines.set(l.id, l);

  const setupDay = setupDayOf(input);
  const firstWeek =
    setupDay !== null && setupDay >= week.start && setupDay <= week.end
      ? setupDay
      : null;
  const inWeek = rows.filter(
    (tx) =>
      tx.deletedAt === null &&
      !tx.beforePocket &&
      tx.date >= week.start &&
      tx.date <= week.end &&
      (firstWeek === null || tx.date >= firstWeek),
  );
  return { months, rows, pending, lines, inWeek, firstWeek };
}

/** One day of the week, as Point's columns draw it (D14). */
export type WeekDay = {
  date: IsoDate;
  /** Expenses − refunds on spending lines and with no line, less a pot's part (as `spent`). */
  spent: Cents;
  /** The part with no line yet (yellow), expenses only, those kept out included. */
  unfiled: Cents;
  /** The day's purchases, listed under the pocket when the day is read. */
  transactionIds: Id[];
};

/** The week's seven days, Monday first: `weekReview`'s `spent` day by day. */
export function weekDays(
  input: MonthInput,
  week: DateRange,
  ...others: (MonthInput | undefined)[]
): WeekDay[] {
  const { pending, lines, inWeek } = weekRows(input, week, others);
  const days: WeekDay[] = [];
  for (let date = week.start; date <= week.end; date = addDays(date, 1)) {
    days.push({ date, spent: 0, unfiled: 0, transactionIds: [] });
  }
  for (const tx of [...inWeek].sort(byDateThenCreation)) {
    const line = tx.lineId === null ? undefined : lines.get(tx.lineId);
    if (line && line.kind !== "spending") continue;
    const day = days.find((d) => d.date === tx.date);
    if (!day) continue;
    const amount = spendingOf(tx, pending);
    day.spent += amount;
    if (tx.type === "expense" && tx.lineId === null) day.unfiled += amount;
    if (tx.type === "expense" || tx.type === "refund")
      day.transactionIds.push(tx.id);
  }
  return days;
}

export function checkInMonths(
  week: DateRange,
  today: IsoDate,
  ctx: CalendarContext,
): MonthKey[] {
  const month = budgetMonthOf(today, ctx.rules);
  const until = addDays(week.end, 7);
  const months = new Set<MonthKey>();
  const weekMonth = budgetMonthOf(week.start, ctx.rules);
  if (weekMonth < month) months.add(weekMonth);
  const following = addMonths(month, 1);
  if (budgetMonthOf(until, ctx.rules) >= following) months.add(following);
  for (const account of ownMonthAccounts(ctx.accounts)?.values() ?? []) {
    const rules = accountRules(account, ctx.rules);
    const last = budgetMonthOf(until, rules);
    for (
      let m = budgetMonthOf(week.start, rules);
      m <= last;
      m = addMonths(m, 1)
    ) {
      if (m !== month) months.add(m);
    }
  }
  return [...months].sort();
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Map<string, T>();
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}

/** As Home's _spent_: expenses less the part a pot pays, refunds back out. */
function spendingOf(tx: Transaction, pending: PendingTransfer[]): Cents {
  if (tx.type === "expense") return tx.amount - potCovered(tx, pending);
  if (tx.type === "refund") return -tx.amount;
  return 0;
}

function byDateThenCreation(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * The day the balances were given: the first month's start, else the earliest
 * account `startingDate`.
 */
function setupDayOf(input: MonthInput): IsoDate | null {
  const first = firstMonthOf(input.rules);
  if (first) return first.start.day;
  let day: IsoDate | null = null;
  for (const a of input.accounts) {
    if (day === null || a.startingDate < day) day = a.startingDate;
  }
  return day;
}

function balanceOf(
  input: MonthInput,
  rows: Transaction[],
): WeekReview["balanceCheck"] {
  const account = input.accounts
    .filter((a) => a.kind === "current" && a.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder)[0];
  if (!account) return null;
  return { accountId: account.id, balance: accountBalance(account, rows) };
}

function meets(range: DateRange, week: DateRange): boolean {
  return range.start <= week.end && range.end >= week.start;
}

/** Months whose range meets the week; `input` alone when none does. */
function monthsOfWeek(months: MonthInput[], week: DateRange): MonthInput[] {
  const met = months.filter((m) => meets(m.range, week));
  return met.length > 0 ? met : months.slice(0, 1);
}

function weeklyLines(
  months: MonthInput[],
  week: DateRange,
  inWeek: Transaction[],
  pending: PendingTransfer[],
): WeekReview["weeklyLines"] {
  const planned = new Map<Id, Cents>();
  const [input] = months;
  const own = input !== undefined && ownMonthAccounts(input.accounts) !== null;
  const met = monthsOfWeek(months, week);
  for (const m of own ? months : met) {
    for (const p of planFor(m.month, m)) {
      if (p.line.kind !== "spending" || p.line.frequency !== "weekly") continue;
      if (lineRules(p.line, m) === m.rules) {
        if (!met.includes(m)) continue;
      } else if (!meets(ownRange(p.line, m.month, m), week)) continue;
      const extra =
        p.override !== null && movedInWeek(m, p.line) === week.start
          ? p.override
          : 0;
      const before = planned.get(p.line.id);
      // A line in both months: the weekly amount once, an extra from either.
      const amount = Math.max(0, p.line.amount + extra);
      if (before === undefined || amount !== p.line.amount) {
        planned.set(p.line.id, amount);
      }
    }
  }
  const rows = [...planned].map(([lineId, amount]) => ({
    lineId,
    planned: amount,
    spent: inWeek
      .filter((tx) => tx.lineId === lineId)
      .reduce((sum, tx) => sum + spendingOf(tx, pending), 0),
  }));
  // Lines in different months: back in plan order.
  return own ? rows.sort(planOrder(input)) : rows;
}

/**
 * The Monday of the week a month's extra was moved in: the Paris day of the
 * override's `updatedAt`, held inside the line's month (as `lineProgress`).
 */
function movedInWeek(m: MonthInput, line: Line): IsoDate | null {
  const o = m.overrides.find(
    (x) => x.month === m.month && x.lineId === line.id,
  );
  if (!o) return null;
  const range = ownRange(line, m.month, m);
  let day = parisDayOf(o.updatedAt);
  if (day < range.start) day = range.start;
  if (day > range.end) day = range.end;
  return weekOf(day).start;
}

function dueNextWeek(
  months: MonthInput[],
  week: DateRange,
  today: IsoDate,
): DueItem[] {
  const start = addDays(week.end, 1);
  const end = addDays(week.end, 7);
  const items: DueItem[] = [];
  for (const m of months) {
    for (const d of dueItems(m, today)) {
      if (d.dueDate < start || d.dueDate > end) continue;
      if (d.status === "settled" || d.status === "skipped") continue;
      items.push(d);
    }
  }
  // Stable: months in order, plan order within a due date.
  return items
    .map((d, i) => ({ d, i }))
    .sort((a, b) =>
      a.d.dueDate === b.d.dueDate
        ? a.i - b.i
        : a.d.dueDate < b.d.dueDate
          ? -1
          : 1,
    )
    .map(({ d }) => d);
}

function lateChanges(
  months: MonthInput[],
  week: DateRange,
): WeekReview["lateChanges"] {
  const entries: CarriedEntry[] = uniqueById(months.flatMap((m) => m.carried));
  return entries
    .filter((c) => {
      if (c.reason !== "lateChange") return false;
      const day = parisDayOf(c.updatedAt);
      return day >= week.start && day <= week.end;
    })
    .sort((a, b) => (a.updatedAt < b.updatedAt ? -1 : 1))
    .map((c) => ({
      fromMonth: c.fromMonth,
      intoMonth: c.intoMonth,
      amount: c.amount,
    }));
}

function straddleOf(
  week: DateRange,
  input: MonthInput,
): WeekReview["straddle"] {
  const parts: NonNullable<WeekReview["straddle"]> = [];
  for (let day = week.start; day <= week.end; day = addDays(day, 1)) {
    const month = budgetMonthOf(day, input.rules);
    const last = parts[parts.length - 1];
    if (last && last.month === month) last.end = day;
    else parts.push({ month, start: day, end: day });
  }
  return parts.length > 1 ? parts : null;
}

// ---- which week, and Home's banner ----

/** The weeks marked done, as both apps hold them (`check_ins` rows). */
type DoneWeeks = readonly Pick<CheckIn, "week">[];

function isDone(week: DateRange, checkIns: DoneWeeks): boolean {
  return checkIns.some((c) => c.week === week.start);
}

/**
 * The week a check-in opened now reviews (weekly-check-in.md, Which week):
 * the week that ended most recently if it isn't done and ended less than two
 * days ago, else the current week so far. Weeks end on Sunday, so that is
 * last week on a Monday (until 23:59 Paris) and the current week otherwise.
 *
 * `today` is the Paris day of `now` (`todayIn(POCKET_TIME_ZONE, now)`); the
 * day alone decides, so `now` is taken only to keep the pair callers pass to
 * `checkInBanner`. `setupDay`, when given: a week that ended before it has
 * nothing to review, so setup's own Monday reviews the week it starts
 * (Phase 7, F1).
 */
export function checkInWeek(
  today: IsoDate,
  _now: Date,
  checkIns: DoneWeeks,
  setupDay?: IsoDate | null,
): DateRange {
  if (isoWeekday(today) === 1) {
    const last = weekOf(addDays(today, -1));
    const beforePocket = setupDay != null && last.end < setupDay;
    if (!isDone(last, checkIns) && !beforePocket) return last;
  }
  return weekOf(today);
}

/** _19:05_: the time of day in Paris, 24-hour, as `settings.reminders` holds it. */
function parisTime(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("hour")}:${get("minute")}`;
}

/**
 * Home's _Le point de la semaine_ banner (home.md § Banners, priority 3): from
 * the weekly reminder's day and time (`weeklyDay`, `weeklyTime`, Paris) until
 * the end of the Monday after, while that week isn't done, whether or not the
 * weekly reminder is on (the banner follows the day the owner chose; it is
 * not a notification). A Monday reminder reviews the week before, from its
 * time to the end of that Monday.
 *
 * `review` is the review of `checkInWeek(today, now, checkIns)` (its `week`
 * and `spent`); pass null before setup is done. `setupDay`, when given, hides
 * the banner of a week that ended before it (nothing to review yet). Null
 * when the banner isn't due.
 */
export function checkInBanner(
  reminders: Pick<Reminders, "weeklyDay" | "weeklyTime">,
  checkIns: DoneWeeks,
  now: Date,
  review: { week: DateRange; spent: Cents } | null,
  setupDay?: IsoDate | null,
): CheckInBanner | null {
  if (review === null) return null;
  const today = todayIn(POCKET_TIME_ZONE, now);
  const weekDay = isoWeekday(today);
  const time = parisTime(now);
  const { weeklyDay, weeklyTime } = reminders;

  let week: DateRange;
  if (weekDay === 1) {
    // Last week's window ends tonight; a Monday reminder opens it at its time.
    if (weeklyDay === 1 && time < weeklyTime) return null;
    week = weekOf(addDays(today, -1));
  } else {
    // This week's window opens on the reminder's day (a Monday reminder's
    // opens next Monday).
    if (weeklyDay === 1 || weekDay < weeklyDay) return null;
    if (weekDay === weeklyDay && time < weeklyTime) return null;
    week = weekOf(today);
  }
  if (isDone(week, checkIns)) return null;
  if (review.week.start !== week.start) return null;
  if (setupDay != null && week.end < setupDay) return null;
  return { week: week.start, spent: review.spent };
}

/**
 * What giving the purchase `transactionId` the line `lineId` does to _Reste à
 * dépenser_ (D14, Point's chips): the month's forecast after, less before.
 * From the engine, so a surprises line (`catchesUnplanned`) that held the
 * purchase gives its room back and nothing is counted twice. `input` is the
 * month the purchase counts for; 0 for a purchase it doesn't hold.
 */
export function assignDelta(
  input: MonthInput,
  today: IsoDate,
  transactionId: Id,
  lineId: Id,
): Cents {
  if (!input.transactions.some((t) => t.id === transactionId)) return 0;
  const after: MonthInput = {
    ...input,
    transactions: input.transactions.map((t) =>
      t.id === transactionId ? { ...t, lineId } : t,
    ),
  };
  return (
    leftToSpend(after, today).forecast - leftToSpend(input, today).forecast
  );
}
