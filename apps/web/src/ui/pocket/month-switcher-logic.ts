// What the month switcher shows (pocket-components § Month switcher).
import {
  addMonths,
  capitalize,
  type DateRange,
  formatMonth,
  formatRange,
  type MonthKey,
  monthName,
  parseMonthKey,
  spokenRange,
} from "@pocket/shared";

/** _Décembre_, or _Janvier 2027_ outside the current year. */
export function monthTitle(month: MonthKey, current: MonthKey): string {
  const [year, mo] = parseMonthKey(month);
  const [currentYear] = parseMonthKey(current);
  return capitalize(
    year === currentYear ? monthName(mo, "long") : formatMonth(month, "long"),
  );
}

export type MonthSwitcherInput = {
  month: MonthKey;
  /** The budget month today falls in. */
  current: MonthKey;
  /** First month after setup. */
  min: MonthKey;
  /** 12 months ahead (Rapports: the current month). */
  max: MonthKey;
  /** The budget month's dates; shown only when they differ from the calendar month. */
  range?: DateRange;
  closed?: boolean;
};

export type MonthSwitcherState = {
  title: string;
  dates: string | null;
  prev: MonthKey | null;
  next: MonthKey | null;
  isCurrent: boolean;
  spoken: string;
};

export function monthSwitcherState(
  input: MonthSwitcherInput,
): MonthSwitcherState {
  const { month, current, min, max, range, closed } = input;
  const title = monthTitle(month, current);
  const startsOnFirst = !range || range.start.endsWith("-01");
  const prev = month > min ? addMonths(month, -1) : null;
  const next = month < max ? addMonths(month, 1) : null;
  const parts = [title];
  if (range) parts.push(spokenRange(range));
  if (closed) parts.push("clôturé");
  else if (month === current) parts.push("en cours");
  return {
    title,
    dates: startsOnFirst || !range ? null : formatRange(range),
    prev,
    next,
    isCurrent: month === current,
    spoken: parts.join(", "),
  };
}
