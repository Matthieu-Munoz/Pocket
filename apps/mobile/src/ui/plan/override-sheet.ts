// What _Changer pour un mois_ offers and says (plan.md § Month overrides):
// its months (audit P16) and its result strip's sentence (audit P15), from
// the shared `overrideMonths` and `overrideResult`, as on the web.
import {
  budgetMonthRange,
  type Cents,
  capitalize,
  formatMonth,
  type IsoDate,
  type Line,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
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
  rules: MonthStartRule[],
  closes: readonly Pick<MonthClose, "month" | "reopenedAt">[],
  selected: MonthKey,
  line: Line,
): { value: MonthKey; label: string }[] {
  const months = overrideMonths(today, rules, closes);
  const values = months.includes(selected)
    ? months
    : [...months, selected].sort();
  return values
    .filter((value) => plannedIn(line, value, rules))
    .map((value) => ({
      value,
      label: capitalize(formatMonth(value, "long")),
    }));
}

/** Whether _Changer pour un mois_ has a month to offer the line at all. */
export function overrideOffered(
  today: IsoDate,
  rules: MonthStartRule[],
  closes: readonly Pick<MonthClose, "month" | "reopenedAt">[],
  line: Line,
): boolean {
  return overrideMonths(today, rules, closes).some((m) =>
    plannedIn(line, m, rules),
  );
}

/**
 * The strip's sentence (P15): _Loyer : 820 € en janvier au lieu de 780 €_.
 * A weekly line's field is an extra on its month base (weekly amount × its
 * day's count, or × days ÷ 7), so the month becomes base + extra; empty,
 * the usual amount alone.
 */
export function overrideStripSentence({
  line,
  month,
  amount,
  rules,
  current,
}: {
  line: Pick<Line, "name" | "amount" | "frequency" | "weekDay">;
  month: MonthKey;
  /** What the field holds: the month's amount, or a weekly line's extra. */
  amount: Cents | null;
  rules: MonthStartRule[];
  /** The current month: another year's month is named with its year. */
  current?: MonthKey;
}): string {
  const usual =
    line.frequency === "weekly"
      ? weeklyBase(
          { amount: line.amount, weekDay: line.weekDay ?? null },
          budgetMonthRange(month, rules),
        )
      : line.amount;
  const typed =
    amount === null
      ? usual
      : line.frequency === "weekly"
        ? usual + amount
        : amount;
  return overrideResult({
    name: line.name,
    month,
    amount: typed,
    usual,
    current,
  });
}
