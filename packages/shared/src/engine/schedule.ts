// Line schedules and the plan (docs/spec/02-concepts.md#line, #weekly-lines,
// #instalment-purchase, #plan). Implemented in Phase 1 (engine-schedule).
import {
  type Frequency,
  INSTALMENT_COUNT_MAX,
  isUndated,
  type Line,
  type LineOverride,
} from "../domain/lines";
import type { Cents, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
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
  monthsBetween,
  occurrencesOfWeekday,
  startDayFor,
} from "./calendar";
import { dayIn, dueDate, isDated } from "./due-date";
import { countedRange, firstMonthOf, ignoredIn } from "./first-month";
import { parisDayOf } from "./paris-day";

export { dueDate };

import type {
  MonthInput,
  PlanContext,
  PlannedLine,
  PlanSummary,
} from "./types";

type Schedule = Pick<
  Line,
  | "defaultAccountId"
  | "kind"
  | "dueDay"
  | "frequency"
  | "archivedAt"
  | "startMonth"
  | "endMonth"
  | "anchorMonth"
>;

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
export function occursIn(line: Schedule, month: MonthKey): boolean {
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
 * expenses and purchases with no date keep their entire amount, even in a
 * short first month.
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
    line.frequency !== "once" &&
    !isUndated(line)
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
export function instalmentMonths(
  line: Schedule & Pick<Line, "instalmentCount">,
  ctx: CalendarContext,
): MonthKey[] {
  const count = line.instalmentCount;
  if (count === null || count < 1) return [];
  const last = lastMonthOf(line, ctx);
  const months: MonthKey[] = [];
  // Every frequency occurs at least once a year: 12 months a payment bound
  // the walk, and one more for each change of day.
  const bound =
    Math.min(count, INSTALMENT_COUNT_MAX) * 12 +
    12 +
    lineRules(line, ctx).length;
  for (let i = 0; months.length < count && i < bound; i += 1) {
    const month = addMonths(line.startMonth, i);
    if (last !== null && month > last) break;
    if (scheduledIn(line, month, ctx)) months.push(month);
  }
  return months;
}

/** The payment fields follow the new bill's actual occurrences. A shortened
 * account month can have no debit. An opening balance can also already
 * include the first payment, leaving the selected month's margin unchanged.
 * While the day is incomplete the hosts retain their provisional split. */
export function instalmentDraftCalendar(
  form: {
    firstMonth: MonthKey;
    accountId: string | null;
    dueDay: string;
    count: string;
  },
  ctx: CalendarContext | null,
): { months: MonthKey[]; firstCounts: boolean } {
  const count = Number(form.count);
  const dueDay = Number(form.dueDay);
  if (
    !ctx ||
    !Number.isInteger(count) ||
    count < 2 ||
    count > INSTALMENT_COUNT_MAX ||
    !Number.isInteger(dueDay) ||
    dueDay < 1 ||
    dueDay > 31
  )
    return { months: [], firstCounts: true };
  const draft: Schedule & Pick<Line, "instalmentCount"> = {
    startMonth: form.firstMonth,
    endMonth: addMonths(form.firstMonth, count - 1),
    anchorMonth: form.firstMonth,
    frequency: "monthly",
    instalmentCount: count,
    defaultAccountId:
      ctx.accounts.find((a) => a.id === form.accountId)?.id ?? null,
    kind: "bill",
    archivedAt: null,
    dueDay,
  };
  const months = instalmentMonths(draft, ctx);
  const opening = firstMonthOf(ctx.rules);
  const date = dueDate(draft, form.firstMonth, ctx);
  return {
    months,
    firstCounts:
      months[0] === form.firstMonth &&
      (!opening || !date || date >= opening.start.day),
  };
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
 * Two devices may create a split and change its account calendar separately.
 * The day change could not move the other device's overrides. Use their
 * explicit payment ranks until a calendar or individual edit places them.
 * Never infer a rank from amounts or timestamps. An explicit month wins over
 * a payment moving into it, as does a copy already placed for that payment.
 */
export function paymentOverrides(
  line: Line,
  stored: LineOverride[],
  ctx: CalendarContext,
  transactions: readonly Pick<
    Transaction,
    | "lineId"
    | "source"
    | "occurrenceMonth"
    | "createdAt"
    | "amount"
    | "deletedAt"
  >[],
): Map<MonthKey, LineOverride> {
  const months = instalmentMonths(line, ctx);
  const placed = new Map<MonthKey, LineOverride>();
  // An explicit choice for a known payment, including zero, takes
  // precedence over a competing month-only import. The latter still
  // overrides an original generated amount. Keep both records intact.
  const priority = (row: LineOverride) =>
    row.instalmentIndex === undefined ? 1 : row.instalmentEdited ? 2 : 0;
  for (const row of stored) {
    const target =
      row.instalmentIndex === undefined
        ? undefined
        : months[row.instalmentIndex];
    // A close on the other device can predate this purchase. Its frozen
    // snapshot stays untouched. An open payment still follows its date.
    const month = target ?? row.month;
    const existing = placed.get(month);
    if (
      !existing ||
      priority(row) > priority(existing) ||
      (priority(row) === priority(existing) &&
        (row.month === month ||
          (existing.month !== month && row.id < existing.id)))
    ) {
      placed.set(month, row);
    }
  }
  // An older device may already have posted the month-keyed amount under
  // the new calendar. Keep that whole schedule: moving its override alone
  // could debit the same large payment again. A payment posted on the old
  // calendar has a different due date for its occurrence month.
  if ([...placed].some(([m, row]) => row.month !== m)) {
    const original = new Map(stored.map((o) => [o.month, o]));
    for (const tx of transactions) {
      const m = tx.occurrenceMonth;
      if (
        tx.lineId !== line.id ||
        tx.source !== "automatic" ||
        tx.deletedAt !== null ||
        !m ||
        !months.includes(m)
      )
        continue;
      if (
        tx.amount !== (placed.get(m)?.amount ?? line.amount) &&
        (original.get(m)?.amount ?? line.amount) !==
          (placed.get(m)?.amount ?? line.amount) &&
        dueDate(line, m, ctx) === tx.createdAt.slice(0, 10)
      )
        return original;
    }
  }
  return placed;
}

/**
 * Amounts the editor can change, ordered by the month the plan displays.
 * Keep the stored id for identity. Commands address the displayed month
 * and settle displaced keys before applying the user's change.
 */
export function effectiveOverrides(
  line: Line,
  input: Pick<
    MonthInput,
    "rules" | "accounts" | "overrides" | "transactions" | "history"
  >,
): LineOverride[] {
  const stored = input.overrides.filter((o) => o.lineId === line.id);
  const rows =
    line.instalmentCount &&
    line.frequency === "monthly" &&
    stored.some((o) => o.instalmentIndex !== undefined)
      ? [
          ...paymentOverrides(
            line,
            stored,
            input,
            input.history ?? input.transactions,
          ),
        ].map(([month, row]) => (month === row.month ? row : { ...row, month }))
      : stored;
  return rows.sort((a, b) => a.month.localeCompare(b.month));
}

/** Ordinary overrides always apply to their stored month. */
function overrideFor(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): Cents | null {
  if (line.instalmentCount && line.frequency === "monthly") {
    const stored = ctx.overrides.filter((o) => o.lineId === line.id);
    if (stored.some((o) => o.instalmentIndex !== undefined)) {
      return (
        paymentOverrides(
          line,
          stored,
          ctx,
          ctx.history ?? ctx.transactions,
        ).get(month)?.amount ?? null
      );
    }
  }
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
  line: Schedule,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  if (line.archivedAt === null) return false;
  const archivedOn = parisDayOf(line.archivedAt);
  return month > lineMonthOf(line, archivedOn, ctx);
}

/**
 * A paid-off loan's bill ends in the month being closed, even if the close
 * ran months later. Match the archive the close wrote so a manual restore
 * and later archive keep their own schedule.
 */
export function loanEndedBefore(
  line: Line,
  month: MonthKey,
  closes: PlanContext["closes"],
): boolean {
  const loanId = line.loanAccountId;
  if (loanId === null || line.archivedAt === null) return false;
  return closes.some(
    (close) =>
      close.reopenedAt === null &&
      close.month < month &&
      close.closedAt === line.archivedAt &&
      close.effects.archivedLineIds.includes(line.id) &&
      close.effects.archivedAccountIds.includes(loanId),
  );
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
  ctx: CalendarContext & Partial<Pick<PlanContext, "closes">>,
): boolean {
  return (
    scheduledIn(line, month, ctx) &&
    !archivedBefore(line, month, ctx) &&
    !(ctx.closes && loanEndedBefore(line, month, ctx.closes)) &&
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
  line: Schedule,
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
export function lastMonthOf(
  line: Schedule,
  ctx: CalendarContext,
): MonthKey | null {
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
  line: Schedule,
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
