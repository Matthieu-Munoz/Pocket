// Line schedules and the plan (docs/spec/02-concepts.md#line, #weekly-lines,
// #instalment-purchase, #plan). Implemented in Phase 1 (engine-schedule).
import { DATED_LINE_KINDS, type Frequency, type Line } from "../domain/lines";
import {
  type Cents,
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import {
  type CalendarContext,
  lineMonthOf,
  lineRules,
  ownRange,
} from "./account-months";
import {
  addMonths,
  type BudgetMonthRange,
  budgetMonthRange,
  type MonthStartRule,
  monthsBetween,
  occurrencesOfWeekday,
  startDayFor,
} from "./calendar";
import { countedRange, ignoredIn } from "./first-month";
import { parisDayOf } from "./paris-day";
import type {
  MonthInput,
  PlanContext,
  PlannedLine,
  PlanSummary,
} from "./types";

/** Months between two occurrences, by frequency (`once` is handled apart). */
const EVERY_N_MONTHS: Record<Exclude<Frequency, "once">, number> = {
  monthly: 1,
  weekly: 1,
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

/**
 * Whether the line's schedule as stored (frequency, anchor, start, end) has an
 * occurrence in this budget month. What a month plans is `scheduledIn` or
 * `plannedIn`: a change of the account's start day can leave a month without
 * the line's day, and move its end.
 */
export function occursIn(line: Line, month: MonthKey): boolean {
  if (month < line.startMonth) return false;
  if (line.endMonth !== null && month > line.endMonth) return false;
  if (line.frequency === "once") return month === line.anchorMonth;
  const every = EVERY_N_MONTHS[line.frequency];
  if (every === 1) return true;
  const anchor = line.anchorMonth ?? line.startMonth;
  const since = monthsBetween(anchor, month);
  return since >= 0 && since % every === 0;
}

/**
 * A weekly line's base for a budget month, before any extra: with a day,
 * `amount × occurrencesOfWeekday(range, weekDay)`; with none,
 * `Math.round(amount × days ÷ 7)` (docs/spec/02-concepts.md#weekly-lines).
 * The plan, moving money (`shifted`) and the editor's sentence all read it.
 */
export function weeklyBase(
  line: Pick<Line, "amount" | "weekDay">,
  range: BudgetMonthRange,
): Cents {
  // `== null`: a line built without the key (an `as` cast) has no day either.
  if (line.weekDay == null) return Math.round((line.amount * range.days) / 7);
  return line.amount * occurrencesOfWeekday(range, line.weekDay);
}

/**
 * The amount planned for the month: 0 if it doesn't occur; the override when
 * there is one; weekly lines their month base (`weeklyBase`) plus the
 * override as an extra, over the line's own month. Rollover carry not
 * included. An instalment line's last payment, with no override, is the
 * remainder (`instalmentRemainder`). In the month the first month's start is
 * in, recurring everyday lines plan the days left only (`countedRange`): their
 * share to the euro, weekly lines their remaining occurrences. One-time
 * expenses keep their entire amount, even in a short first month.
 */
export function plannedAmount(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): Cents {
  if (!plannedIn(line, month, ctx)) return 0;
  return amountIn(line, month, ctx, countedRange(line, month, ctx));
}

// A weekly override is a signed difference in the month's total. For a
// monthly line the editor's one-month amount is the exact replacement.
export function planOverrideAmount(input: MonthInput, draft: Line): number {
  const saved = input.lines.find((l) => l.id === draft.id);
  if (!saved || draft.frequency !== "weekly") return draft.amount;
  const base = { ...input, overrides: [] };
  return (
    plannedAmount(draft, input.month, base) -
    plannedAmount({ ...draft, amount: saved.amount }, input.month, base)
  );
}

/**
 * What the month would plan for the line had it been there from its first
 * day: what an ignored payment is worth (`ignoredIn`), in pencil. Read only
 * in a month its schedule plans (`scheduledIn`).
 */
export function usualAmount(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): Cents {
  return amountIn(line, month, ctx, ownRange(line, month, ctx));
}

function amountIn(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
  range: BudgetMonthRange,
): Cents {
  const override = overrideFor(line, month, ctx);
  if (line.frequency === "weekly") {
    return Math.max(0, weeklyBase(line, range) + (override ?? 0));
  }
  if (
    override === null &&
    line.kind === "spending" &&
    line.frequency !== "once"
  ) {
    const { days } = ownRange(line, month, ctx);
    if (range.days < days) {
      return Math.round((line.amount * range.days) / days / 100) * 100;
    }
  }
  if (override === null && isLastInstalment(line, month, ctx)) {
    return instalmentRemainder(line, ctx);
  }
  // A negative override only makes sense as a weekly extra; never plan below 0.
  return Math.max(0, override ?? line.amount);
}

/**
 * The months of an instalment line's payments: its first `instalmentCount`
 * occurrences from `startMonth` (one a month for the lines the instalment
 * route creates), none past its last month. They are the months `scheduledIn`
 * gives, so a month left out by a change of day moves the rest one later.
 * Fewer than the count when the end month cuts the schedule short; empty for
 * a line without a count.
 */
export function instalmentMonths(line: Line, ctx: CalendarContext): MonthKey[] {
  const count = line.instalmentCount;
  if (count === null || count < 1) return [];
  const last = lastMonthOf(line, ctx);
  const months: MonthKey[] = [];
  // Every frequency occurs at least once a year: 12 months a payment bound
  // the walk, and one more for each change of day.
  const bound = count * 12 + 12 + lineRules(line, ctx).length;
  for (let i = 0; months.length < count && i < bound; i += 1) {
    const month = addMonths(line.startMonth, i);
    if (last !== null && month > last) break;
    if (scheduledIn(line, month, ctx)) months.push(month);
  }
  return months;
}

/** Whether the month is an instalment line's last payment (its count-th occurrence). */
function isLastInstalment(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  if (line.instalmentCount === null || line.instalmentTotal === null) {
    return false;
  }
  const months = instalmentMonths(line, ctx);
  return months.length === line.instalmentCount && months.at(-1) === month;
}

/**
 * The last payment: the total less what the earlier payments plan (each its
 * override, else the line's amount). 899,99 € in 4 at 225 € → 224,99 €; with
 * _Chaque paiement_'s overrides on earlier months, still what makes the total.
 */
function instalmentRemainder(line: Line, ctx: PlanContext): Cents {
  const earlier = instalmentMonths(line, ctx).slice(0, -1);
  let planned = 0;
  for (const month of earlier) {
    planned += Math.max(0, overrideFor(line, month, ctx) ?? line.amount);
  }
  return Math.max(0, (line.instalmentTotal ?? 0) - planned);
}

/**
 * The month's override amount for the line, or null: always the one stored
 * for that very month, the month a screen shows and _Pas ce mois-ci_ writes.
 * When a change of an account's day moves payments to another month, the
 * command that makes the change moves their stored overrides with them
 * (`placeAgain`). Never map months here too: they would move twice, and a
 * payment skipped after the change would skip another one.
 */
function overrideFor(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): Cents | null {
  const found = ctx.overrides.find(
    (o) => o.lineId === line.id && o.month === month,
  );
  return found ? found.amount : null;
}

/**
 * Whether the line was archived in a budget month before this one. An archived
 * line still plans the month it was archived in (Europe/Paris civil date of
 * `archivedAt`, in the line's own calendar), and nothing after it; its
 * schedule is untouched, so unarchiving brings the later months back.
 */
function archivedBefore(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  if (line.archivedAt === null) return false;
  const archivedOn = parisDayOf(line.archivedAt);
  return month > lineMonthOf(line, archivedOn, ctx);
}

/**
 * Whether the line is planned in the month: its schedule plans it there
 * (`scheduledIn`), it wasn't archived in an earlier budget month (as for
 * `planFor`), and the first month's opening doesn't already hold it
 * (`ignoredIn`).
 */
export function plannedIn(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  return (
    scheduledIn(line, month, ctx) &&
    !archivedBefore(line, month, ctx) &&
    !ignoredIn(line, month, ctx)
  );
}

/**
 * Whether the line's schedule plans the month on its account's calendar,
 * archived or not: `occursIn` until its last month (`lastMonthOf`), less the
 * months a change of day left without its day (`dayLeftOut`). With no account
 * setting it is `occursIn`.
 */
export function scheduledIn(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  if (lineRules(line, ctx) === ctx.rules) return occursIn(line, month);
  const endMonth = lastMonthOf(line, ctx);
  return (
    occursIn({ ...line, endMonth }, month) && !nextHasDay(line, month, ctx)
  );
}

/**
 * The line's last month, null with no end: its `endMonth`, one month later
 * for each month a change of its account's day left out, so a monthly line
 * keeps its number of payments (an instalment purchase, a loan, a line until
 * a month). Worked out here, never stored: back on the budget's month, the
 * line has its first months again.
 */
export function lastMonthOf(line: Line, ctx: CalendarContext): MonthKey | null {
  const rules = lineRules(line, ctx);
  if (line.endMonth === null || rules === ctx.rules) return line.endMonth;
  let last = line.endMonth;
  // Only the month before a new day can be cut short of the line's.
  for (const before of rules.map((r) => addMonths(r.fromMonth, -1)).sort()) {
    if (before > last) break;
    if (nextHasDay(line, before, ctx)) last = addMonths(last, 1);
  }
  return last;
}

/**
 * Whether the line still has a month to come or under way: not archived, and
 * its last month not over. `current` is the budget's month; on an account
 * later than the budget, the line's own month may still be the one before.
 */
export function lineRuns(
  line: Line,
  current: MonthKey,
  today: IsoDate,
  ctx: CalendarContext,
): boolean {
  if (line.archivedAt !== null) return false;
  const last = lastMonthOf(line, ctx);
  if (last === null || last >= current) return true;
  return last >= lineMonthOf(line, today, ctx);
}

/**
 * Whether a change of the account's start day left the month without the
 * line's day, which the next month plans: from the 5th to the 2nd in janvier,
 * décembre runs 5 December → 1 January and the 3rd of January is janvier's.
 * False outside the line's months.
 */
export function dayLeftOut(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  const last = lastMonthOf(line, ctx);
  return (last === null || month <= last) && nextHasDay(line, month, ctx);
}

/**
 * `dayLeftOut`, the line's end apart. True only when the next month plans the
 * very day this one is missing, so a payment is planned once, never lost:
 *
 * - the line is monthly. A one-off or a line every N months has no occurrence
 *   in the next month: it stays, on the month's last day (`dueDate`);
 * - the change is the account's: this month's start day or the next one's
 *   isn't the budget's. The budget's own change keeps its clamp;
 * - the day falls after the month's end, and in the next month it falls in
 *   the same calendar month. A start day of 31 held all year also ends mars
 *   before the 30th, but avril's 30th is in May: mars keeps its own;
 * - the line wasn't archived before the next month began.
 */
function nextHasDay(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  const rules = lineRules(line, ctx);
  if (rules === ctx.rules || !isDated(line)) return false;
  if (line.frequency !== "monthly" || month < line.startMonth) return false;
  const next = addMonths(month, 1);
  if (
    startDayFor(month, rules) === startDayFor(month, ctx.rules) &&
    startDayFor(next, rules) === startDayFor(next, ctx.rules)
  ) {
    return false;
  }
  const date = dayIn(line.dueDay, month, rules);
  return (
    date > budgetMonthRange(month, rules).end &&
    date === dayIn(line.dueDay, next, rules) &&
    !archivedBefore(line, next, ctx)
  );
}

/**
 * The line's day in the budget month, before any clamp to its end: in the
 * calendar month the budget month starts in, or in the next one when the day
 * comes before the start day; a day past that calendar month's end is its
 * last day.
 */
function dayIn(
  dueDay: number,
  month: MonthKey,
  rules: MonthStartRule[],
): IsoDate {
  const target =
    dueDay < startDayFor(month, rules) ? addMonths(month, 1) : month;
  const [y, m] = parseMonthKey(target);
  return makeIsoDate(y, m, Math.min(dueDay, lastDayOfMonth(y, m)));
}

type DatedFields = Pick<Line, "kind" | "dueDay" | "defaultAccountId">;
function isDated(line: DatedFields): line is DatedFields & { dueDay: number } {
  return DATED_LINE_KINDS.includes(line.kind) && line.dueDay !== null;
}

/**
 * A dated line's due date in the budget month: its due day in the calendar
 * month the budget month starts in, or in the next one when that day comes
 * before the start day; a day past a month's end falls on its last day. Null
 * for spending lines.
 *
 * "The start day" is the setting (the rule's day), not the day a short month
 * clamps it to: with start day 31, budget month février runs 28 Feb → 30 Mar
 * and due day 30 falls on 30 March, not on 28 February. With start days 29–31
 * a budget month can hold no such day at all (31 Jan → 27 Feb has no 30th):
 * the date then falls on the budget month's last day, so it always lies
 * within `budgetMonthRange(month, rules)`, `rules` being the line's own
 * (`lineRules`).
 */
export function dueDate(
  line: DatedFields,
  month: MonthKey,
  ctx: CalendarContext,
): IsoDate | null {
  if (!isDated(line)) return null;
  const rules = lineRules(line, ctx);
  const date = dayIn(line.dueDay, month, rules);
  // Never before the start (the start day is the rule's day, clamped the same
  // way); past the end only when the budget month has no such day.
  const { end } = budgetMonthRange(month, rules);
  if (date > end) return end;
  return date;
}

/**
 * Plan's summary figures from `planFor`'s result: _Revenus prévus_,
 * _Dépenses prévues_ (bills paid from a pot left out), _Marge prévue_.
 * `opening`: what the first month starts from (`openingOf`), in its margin.
 */
export function planSummary(
  planned: PlannedLine[],
  opening?: Cents,
): PlanSummary {
  let income = 0;
  let expenses = 0;
  for (const { line, planned: amount, carried } of planned) {
    if (line.kind === "income") income += amount + carried;
    else if (!(line.kind === "bill" && line.paidFromPotId !== null)) {
      expenses += amount + carried;
    }
  }
  const margin = (opening ?? 0) + income - expenses;
  return {
    income,
    expenses,
    margin,
    ...(opening === undefined ? {} : { opening }),
  };
}

/** `ceil(total ÷ count)` each, the last payment takes the remainder. */
export function instalmentSchedule(total: Cents, count: number): Cents[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Instalment count must be 1 or more, got ${count}`);
  }
  if (!Number.isInteger(total)) {
    throw new RangeError(`Instalment total must be whole cents, got ${total}`);
  }
  const each = Math.ceil(total / count);
  const last = total - each * (count - 1);
  if (each <= 0 || last <= 0) {
    throw new RangeError(
      `${total} in ${count} payments leaves a payment of 0 or less`,
    );
  }
  return [...Array.from({ length: count - 1 }, () => each), last];
}

/**
 * Every line occurring in the month, in plan order, with its planned amount.
 * A month skipped by an override still shows, at 0; lines that don't occur or
 * were archived in an earlier budget month are left out.
 *
 * Plan order is group order (`ctx.groups` by `sortOrder`), then line order in
 * the group (`sortOrder`). A line whose group isn't in `ctx.groups` comes last.
 */
export function planFor(month: MonthKey, ctx: PlanContext): PlannedLine[] {
  const groupRank = new Map<string, number>(
    [...ctx.groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g, i) => [g.id, i]),
  );
  const rank = (line: Line) =>
    groupRank.get(line.groupId) ?? Number.MAX_SAFE_INTEGER;
  return ctx.lines
    .filter((line) => plannedIn(line, month, ctx))
    .sort((a, b) => rank(a) - rank(b) || a.sortOrder - b.sortOrder)
    .map((line) => ({
      line,
      month,
      planned: plannedAmount(line, month, ctx),
      override: overrideFor(line, month, ctx),
      carried: ctx.carried
        .filter(
          (c) =>
            c.reason === "rollover" &&
            c.lineId === line.id &&
            c.intoMonth === month,
        )
        .reduce((sum, c) => sum + c.amount, 0),
      dueDate: dueDate(line, month, ctx),
    }));
}
