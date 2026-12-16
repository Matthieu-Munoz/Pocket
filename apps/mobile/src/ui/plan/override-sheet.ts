// What _Changer pour un mois_ offers and says (plan.md § Month overrides):
// its months (audit P16) and its result strip's sentence (audit P15), from
// the shared `overrideMonths` and `overrideResult`, as on the web.
import {
  type CalendarContext,
  type Cents,
  capitalize,
  countedRange,
  formatMonth,
  type IsoDate,
  type Line,
  type MonthClose,
  type MonthKey,
  overrideMonths,
  overrideResult,
  plannedIn,
  weeklyBase,
} from "@pocket/shared";

/**
 * The month picker's options (P16): the past budget months still open, then
 * the current month and the eleven after it, labelled _Décembre 2026_; the
 * month the sheet opened on stays selectable, in order. Only the months the
 * line plans (`plannedIn`): a month it doesn't plan has no amount to change
 * (a yearly bill offers its due month).
 */
export function overrideSheetMonths(
  today: IsoDate,
  calendar: CalendarContext,
  closes: readonly Pick<MonthClose, "month" | "reopenedAt">[],
  selected: MonthKey,
  line: Line,
): { value: MonthKey; label: string }[] {
  const months = overrideMonths(today, calendar.rules, closes);
  const values = months.includes(selected)
    ? months
    : [...months, selected].sort();
  return values
    .filter((value) => plannedIn(line, value, calendar))
    .map((value) => ({
      value,
      label: capitalize(formatMonth(value, "long")),
    }));
}

/** Whether _Changer pour un mois_ has a month to offer the line at all. */
export function overrideOffered(
  today: IsoDate,
  calendar: CalendarContext,
  closes: readonly Pick<MonthClose, "month" | "reopenedAt">[],
  line: Line,
): boolean {
  return overrideMonths(today, calendar.rules, closes).some((m) =>
    plannedIn(line, m, calendar),
  );
}

/**
 * The strip's sentence (P15): _Loyer : 820 € en janvier au lieu de 780 €_.
 * _Au lieu de_ is what the month plans before the change, carry included
 * (`monthPlan`, Plan's `planned` + `carried` for that month; audit question
 * 9, decided 15 December). Without it (a month Plan can't read) the usual
 * amount stands in. The engine adds the carry on top of an override, so the
 * month becomes the typed amount plus the carry: Cadeaux in décembre, 120 € +
 * 30 € carried, typed 200 € reads _Cadeaux : 230 € en décembre au lieu de
 * 150 €_. A weekly line's field is an extra on its month base (weekly amount
 * × its day's count, or × days ÷ 7), so the month becomes base + extra +
 * carry. Empty, or when the result equals the month's plan, that amount alone.
 */
export function overrideStripSentence({
  line,
  month,
  amount,
  calendar,
  current,
  monthPlan,
}: {
  line: Pick<
    Line,
    "name" | "amount" | "frequency" | "weekDay" | "defaultAccountId"
  >;
  month: MonthKey;
  /** What the field holds: the month's amount, or a weekly line's extra. */
  amount: Cents | null;
  /** The budget's rules and the accounts: a weekly line counts its own days. */
  calendar: CalendarContext;
  /** The current month: another year's month is named with its year. */
  current?: MonthKey;
  /** What Plan plans for the line that month: after any override, and its carry. */
  monthPlan?: { planned: Cents; carried: Cents } | null;
}): string {
  const base =
    line.frequency === "weekly"
      ? weeklyBase(
          { amount: line.amount, weekDay: line.weekDay ?? null },
          countedRange(line, month, calendar),
        )
      : line.amount;
  const carried = monthPlan?.carried ?? 0;
  const usual = monthPlan ? monthPlan.planned + monthPlan.carried : base;
  // The engine adds the carry on top of an override, for both kinds of line:
  // the month becomes the typed amount (a weekly line's extra on its base)
  // plus the carry.
  // Below zero the month plans 0, as the engine clamps (MP-P4).
  const typed =
    amount === null
      ? usual
      : Math.max(0, line.frequency === "weekly" ? base + amount : amount) +
        carried;
  return overrideResult({
    name: line.name,
    month,
    amount: typed,
    usual,
    current,
  });
}
