// The month list sheet's rows (bars spec § Android build, _Choisir un
// mois_): every month the screen can show, newest first, opened at the
// selected one. Each row has the name (the highlighter on the current
// month, pencil for a future one), its dates, and _Clôturé_ / _À venir_ /
// _En cours_ at the end; _Revenir à ce mois-ci_ sits at the top while away.
import {
  addMonths,
  formatMoney,
  HOME_COPY,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
  spokenMoney,
} from "@pocket/shared";
import { type MonthMark, monthMark } from "./header";

/** 09-content § Component copy (month switcher, month list). */
export const MONTH_LIST_COPY = {
  title: "Choisir un mois",
  backToNow: HOME_COPY.backToToday,
  closed: "Clôturé",
  upcoming: "À venir",
  current: "En cours",
} as const;

export type MonthListRow = {
  month: MonthKey;
  title: string;
  range: string | null;
  word: string | null;
  margin?: string;
  spent?: string;
  mark: MonthMark;
  selected: boolean;
  /** _Octobre, du 5 octobre au 4 novembre, clôturé_ */
  spoken: string;
};

export function monthListRows(i: {
  bounds: { first: MonthKey; current: MonthKey; last: MonthKey };
  selected: MonthKey;
  today: IsoDate;
  rules: MonthStartRule[];
  closed: ReadonlySet<MonthKey>;
  marginFor?: (month: MonthKey) => number;
  activityTotals?: ReadonlyMap<MonthKey, number>;
}): { rows: MonthListRow[]; selectedIndex: number; backToNow: boolean } {
  const rows: MonthListRow[] = [];
  for (let m = i.bounds.last; m >= i.bounds.first; m = addMonths(m, -1)) {
    const closed = i.closed.has(m);
    const text = monthSwitcherText(m, i.today, i.rules, {
      closed,
      menu: false,
    });
    const mark = monthMark({
      isCurrent: text.isCurrent,
      isFuture: text.isFuture,
      closed,
    });
    const margin = i.marginFor?.(m);
    const spent = i.activityTotals?.get(m);
    const spoken =
      text.spoken.replace(/\.$/, "") +
      (spent === undefined
        ? ""
        : `, ${spokenMoney(spent)} dépensés au fil du mois`);
    rows.push({
      month: m,
      title: text.title,
      range: text.range,
      word: closed
        ? MONTH_LIST_COPY.closed
        : text.isCurrent
          ? MONTH_LIST_COPY.current
          : text.isFuture
            ? MONTH_LIST_COPY.upcoming
            : null,
      mark: i.activityTotals && mark === "highlight" ? "none" : mark,
      ...(spent === undefined
        ? {}
        : { spent: formatMoney(spent, { centsMode: "always" }) }),
      selected: m === i.selected,
      spoken:
        margin === undefined
          ? spoken
          : `${spoken}, ${spokenMoney(margin)} de marge`,
      ...(margin === undefined
        ? {}
        : { margin: formatMoney(margin, { centsMode: "always" }) }),
    });
  }
  return {
    rows,
    selectedIndex: Math.max(
      0,
      rows.findIndex((r) => r.selected),
    ),
    backToNow: i.selected !== i.bounds.current,
  };
}

/** The months closed and not reopened (they show `task_alt`, _Clôturé_). */
export function closedMonths(
  closes: readonly { month: MonthKey; reopenedAt: string | null }[],
): ReadonlySet<MonthKey> {
  return new Set(
    closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
  );
}

/** Field labels include the year. Keep a no-end option separate from dates. */
export function formMonthRows<V extends string>(
  options: readonly { value: V; label: string }[],
  selected: V | null,
  current: string,
) {
  return [...options]
    .sort((a, b) => b.value.localeCompare(a.value))
    .map(({ value, label }) => {
      const isCurrent = value === current;
      const isFuture = value !== "none" && value > current;
      const word = isCurrent
        ? MONTH_LIST_COPY.current
        : isFuture
          ? MONTH_LIST_COPY.upcoming
          : null;
      return {
        month: value,
        title: label,
        range: null,
        selected: value === selected,
        word,
        mark: monthMark({ isCurrent, isFuture, closed: false }),
        spoken: word ? `${label}, ${word.toLowerCase()}` : label,
      };
    });
}
