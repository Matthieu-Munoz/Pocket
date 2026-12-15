// Each account's own month (owner round 3, design §4; docs/spec/02-concepts.md,
// "Budget month"). An account may start its months on a day of its own; a line
// follows its default account, a row its line, else the account that paid.
// Month keys stay shared: only the dates a month covers differ. Pure.
import type { Account, AccountMonthStart } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import {
  addMonths,
  type BudgetMonthRange,
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
  startDayFor,
} from "./calendar";
import type { PlanContext } from "./types";

/** What a line's calendar is read from: the budget's rules and the accounts. */
export type CalendarContext = Pick<PlanContext, "rules" | "accounts">;
/** What a row's calendar is read from: the same, and the lines. */
export type RowContext = CalendarContext & Pick<PlanContext, "lines">;

/**
 * An account's calendar over the budget's. With no setting it is the `base`
 * array itself: the calendar's memo (`calendar.ts`) is keyed by array, and so
 * is "this account follows the budget". Otherwise one array per (account,
 * base) pair, for the same reason: both are data, never changed in place.
 *
 * In each month where either calendar changes, the day is the account's
 * latest entry's; with none yet, or a null one (_Comme le budget_), the
 * budget's day for that month.
 */
export function accountRules(
  account: Pick<Account, "monthStart"> | null | undefined,
  base: MonthStartRule[],
): MonthStartRule[] {
  if (!account || !hasOwnMonth(account)) return base;
  let perBase = ownRules.get(account);
  if (!perBase) {
    perBase = new WeakMap();
    ownRules.set(account, perBase);
  }
  let rules = perBase.get(base);
  if (!rules) {
    rules = mergedRules(account.monthStart, base);
    perBase.set(base, rules);
  }
  return rules;
}

const ownRules = new WeakMap<
  Pick<Account, "monthStart">,
  WeakMap<readonly MonthStartRule[], MonthStartRule[]>
>();

function hasOwnMonth(account: Pick<Account, "monthStart">): boolean {
  // `?.`: an account built without the key (an `as` cast) has no setting either.
  return (account.monthStart?.length ?? 0) > 0;
}

function mergedRules(
  own: Account["monthStart"],
  base: MonthStartRule[],
): MonthStartRule[] {
  const months = new Set([...base, ...own].map((r) => r.fromMonth));
  const ordered = [...own].sort((a, b) => (a.fromMonth < b.fromMonth ? -1 : 1));
  return [...months].sort().map((fromMonth) => ({
    fromMonth,
    startDay:
      ordered.filter((e) => e.fromMonth <= fromMonth).at(-1)?.startDay ??
      startDayFor(fromMonth, base),
  }));
}

/**
 * The accounts with a month of their own, by id; null when there is none, the
 * usual case, where every line and row reads the budget's calendar at once.
 */
export function ownMonthAccounts(
  accounts: Account[],
): ReadonlyMap<Id, Account> | null {
  let own = ownAccounts.get(accounts);
  if (own === undefined) {
    const found = accounts.filter(hasOwnMonth);
    own = found.length > 0 ? new Map(found.map((a) => [a.id, a])) : null;
    ownAccounts.set(accounts, own);
  }
  return own;
}

const ownAccounts = new WeakMap<
  readonly Account[],
  ReadonlyMap<Id, Account> | null
>();

/** A line's calendar: its default account's, or the budget's without one. */
export function lineRules(
  line: Pick<Line, "defaultAccountId">,
  ctx: CalendarContext,
): MonthStartRule[] {
  const own = ownMonthAccounts(ctx.accounts);
  if (!own || line.defaultAccountId === null) return ctx.rules;
  return accountRules(own.get(line.defaultAccountId), ctx.rules);
}

/**
 * A row's calendar: its line's, whichever account paid; with no line (or one
 * that is gone), the account that paid.
 */
export function rowRules(
  row: { lineId: Id | null; accountId: Id },
  ctx: RowContext,
): MonthStartRule[] {
  const own = ownMonthAccounts(ctx.accounts);
  if (!own) return ctx.rules;
  const line =
    row.lineId === null ? undefined : linesById(ctx.lines).get(row.lineId);
  if (line) return lineRules(line, ctx);
  return accountRules(own.get(row.accountId), ctx.rules);
}

const lineIndexes = new WeakMap<readonly Line[], ReadonlyMap<Id, Line>>();

function linesById(lines: Line[]): ReadonlyMap<Id, Line> {
  let index = lineIndexes.get(lines);
  if (!index) {
    index = new Map(lines.map((l) => [l.id, l]));
    lineIndexes.set(lines, index);
  }
  return index;
}

/**
 * The month a stored row counts for: its `countsFor` (chosen by hand, or
 * resolved when it was written), else the month its date is in on its own
 * calendar (`rowRules`).
 */
export function countedMonthOf(
  row: {
    countsFor: MonthKey | null;
    date: IsoDate;
    lineId: Id | null;
    accountId: Id;
  },
  ctx: RowContext,
): MonthKey {
  return row.countsFor ?? budgetMonthOf(row.date, rowRules(row, ctx));
}

/** The month `today` is in for the line. */
export function lineMonthOf(
  line: Pick<Line, "defaultAccountId">,
  today: IsoDate,
  ctx: CalendarContext,
): MonthKey {
  return budgetMonthOf(today, lineRules(line, ctx));
}

/**
 * One object per calendar a set of rows is read on, for memos keyed by it
 * (`rowsOfMonth`): the budget's rules array while no account has its own
 * month, else one key per (rules, accounts, lines).
 */
export function rowCalendarKey(ctx: RowContext): object {
  if (!ownMonthAccounts(ctx.accounts)) return ctx.rules;
  const perAccounts = keyed(calendarKeys, ctx.rules, () => new WeakMap());
  const perLines = keyed(perAccounts, ctx.accounts, () => new WeakMap());
  return keyed(perLines, ctx.lines, () => ({}));
}

const calendarKeys = new WeakMap<
  object,
  WeakMap<object, WeakMap<object, object>>
>();

function keyed<V>(map: WeakMap<object, V>, key: object, make: () => V): V {
  let value = map.get(key);
  if (value === undefined) {
    value = make();
    map.set(key, value);
  }
  return value;
}

/** The dates `month` covers for the line: its account's own, else the budget's. */
export function ownRange(
  line: Pick<Line, "defaultAccountId">,
  month: MonthKey,
  ctx: CalendarContext,
): BudgetMonthRange {
  return budgetMonthRange(month, lineRules(line, ctx));
}

/**
 * The month's last day, the budget's or an active account's own, whichever is
 * later: the month can be closed from the next day.
 */
export function monthOverAfter(month: MonthKey, ctx: CalendarContext): IsoDate {
  let last = budgetMonthRange(month, ctx.rules).end;
  for (const account of ownMonthAccounts(ctx.accounts)?.values() ?? []) {
    if (account.archivedAt !== null) continue;
    const { end } = budgetMonthRange(month, accountRules(account, ctx.rules));
    if (end > last) last = end;
  }
  return last;
}

/**
 * An account's setting after _Début du mois_ is changed to `startDay` (null:
 * _Comme le budget_). It applies from the month `today` is in for the
 * account, or from the next one:
 *
 * - when the month before is closed (`closed`: the months with a live close),
 *   since this month's first day is the closed one's end;
 * - when this month is the budget's first and would start later: the days
 *   before would belong to no month. Back where the budget's own starts, it
 *   changes at once: those days were before Pocket's first month, and their
 *   rows return there (`placeAgain`).
 *
 * Entries from that month on are replaced, and one that repeats the day
 * before it is dropped. The day already set: the same array, nothing to write.
 */
export function changeAccountStart(input: {
  monthStart: AccountMonthStart[];
  base: MonthStartRule[];
  closed: ReadonlySet<MonthKey>;
  today: IsoDate;
  startDay: number | null;
}): AccountMonthStart[] {
  const { monthStart, base, closed, today, startDay } = input;
  const ordered = [...monthStart].sort((a, b) =>
    a.fromMonth < b.fromMonth ? -1 : 1,
  );
  if ((ordered.at(-1)?.startDay ?? null) === startDay) return monthStart;

  const rules = accountRules({ monthStart }, base);
  const first = firstRuleMonth(base);
  let from = budgetMonthOf(today, rules);
  if (from < first) from = first;
  while (closed.has(from) || closed.has(addMonths(from, -1))) {
    from = addMonths(from, 1);
  }
  const startsFrom = (month: MonthKey): AccountMonthStart[] =>
    [
      ...ordered.filter((e) => e.fromMonth < month),
      { fromMonth: month, startDay },
    ].filter(
      (e, i, all) => e.startDay !== (i === 0 ? null : all[i - 1]?.startDay),
    );
  const next = startsFrom(from);
  const firstDay = (own: AccountMonthStart[]) =>
    budgetMonthRange(first, accountRules({ monthStart: own }, base)).start;
  const start = firstDay(next);
  if (
    from === first &&
    start > firstDay(monthStart) &&
    start !== budgetMonthRange(first, base).start
  ) {
    return startsFrom(addMonths(from, 1));
  }
  return next;
}

/** The budget's first month. Month keys compare as strings. */
export function firstRuleMonth(base: MonthStartRule[]): MonthKey {
  const first = base.map((r) => r.fromMonth).sort()[0];
  if (first === undefined) throw new Error("No month start rule");
  return first;
}
