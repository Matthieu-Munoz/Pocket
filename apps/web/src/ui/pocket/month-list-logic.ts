// The month list's rows and keys (system-components § Date and time pickers,
// Month list): one listbox for every month choice.
import {
  addMonths,
  type Cents,
  formatMoney,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
  spokenMoney,
} from "@pocket/shared";
import { monthTitle } from "./month-switcher-logic";

export type MonthListRow = {
  month: MonthKey;
  /** _Décembre_; _Janvier 2027_ outside the current year. */
  title: string;
  margin?: string;
  spending?: string;
  /** _5 déc. → 4 janv._, or null for calendar months. */
  range: string | null;
  /** _Novembre, du 5 novembre au 4 décembre, clôturé_ */
  spoken: string;
  closed: boolean;
  /** The budget month today falls in: its name carries the highlighter. */
  isCurrent: boolean;
  /** After the current month: its name in pencil, _À venir_. */
  isFuture: boolean;
  /** The month the trigger shows. */
  selected: boolean;
  /** Can't be chosen here: shown, `aria-disabled`, not hidden. */
  disabled: boolean;
};

export type MonthListInput = {
  /** Oldest month listed. */
  from: MonthKey;
  /** Newest month listed. */
  to: MonthKey;
  selected: MonthKey | null;
  /** The budget month today falls in. */
  current: MonthKey;
  /** With `rules`, every row gets its dates. */
  today?: IsoDate;
  rules?: MonthStartRule[];
  closedMonths?: readonly MonthKey[];
  /** Months this field accepts (default: all). */
  spending?: ReadonlyMap<MonthKey, Cents>;
  marginFor?: (month: MonthKey) => Cents;
  choosable?: (month: MonthKey) => boolean;
};

/** Rows newest first: _Janvier 2027_, _Décembre_, _Novembre_… */
export function monthListRows(input: MonthListInput): MonthListRow[] {
  const { from, to, selected, current, today, rules, choosable } = input;
  const closedSet = new Set(input.closedMonths ?? []);
  const rows: MonthListRow[] = [];
  for (let month = to; month >= from; month = addMonths(month, -1)) {
    const closed = closedSet.has(month);
    const isCurrent = month === current;
    let title: string;
    let range: string | null = null;
    let spoken: string;
    if (today && rules) {
      const text = monthSwitcherText(month, today, rules, {
        closed,
        menu: false,
      });
      title = text.title;
      range = text.range;
      spoken = text.spoken.replace(/\.$/, "");
    } else {
      title = monthTitle(month, current);
      const state = closed ? "clôturé" : isCurrent ? "en cours" : null;
      spoken = state ? `${title}, ${state}` : title;
    }
    const spending = input.spending?.get(month);
    if (spending !== undefined)
      spoken += `, ${spokenMoney(spending)} dépensés au fil du mois`;
    const margin = input.marginFor?.(month);
    rows.push({
      month,
      title,
      range,
      spoken:
        margin === undefined
          ? spoken
          : `${spoken}, ${spokenMoney(margin)} de marge`,
      ...(spending === undefined
        ? {}
        : { spending: formatMoney(spending, { centsMode: "always" }) }),
      ...(margin === undefined
        ? {}
        : { margin: formatMoney(margin, { centsMode: "always" }) }),
      closed,
      isCurrent,
      isFuture: month > current,
      selected: month === selected,
      disabled: choosable ? !choosable(month) : false,
    });
  }
  return rows;
}
