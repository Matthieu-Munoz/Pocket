// The month list's rows and keys (system-components § Date and time pickers,
// Month list): one listbox for every month choice.
import {
  addMonths,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
} from "@pocket/shared";
import { monthTitle } from "./month-switcher-logic";

export type MonthListRow = {
  month: MonthKey;
  /** _Décembre_; _Janvier 2027_ outside the current year. */
  title: string;
  /** _5 déc. → 4 janv._, or null for calendar months. */
  range: string | null;
  /** _Novembre, du 5 novembre au 4 décembre, clôturé_ */
  spoken: string;
  closed: boolean;
  /** The budget month today falls in: its name carries the highlighter. */
  isCurrent: boolean;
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
    rows.push({
      month,
      title,
      range,
      spoken,
      closed,
      isCurrent,
      selected: month === selected,
      disabled: choosable ? !choosable(month) : false,
    });
  }
  return rows;
}

const PAGE = 10;

/**
 * The listbox's next active row for `key` (arrows, Home, End, PageUp,
 * PageDown; no wrapping), or null when the key isn't a move.
 */
export function listboxMove(
  key: string,
  index: number,
  count: number,
): number | null {
  const last = count - 1;
  const clamp = (i: number) => Math.max(0, Math.min(last, i));
  switch (key) {
    case "ArrowDown":
      return clamp(index + 1);
    case "ArrowUp":
      return clamp(index - 1);
    case "Home":
      return 0;
    case "End":
      return last;
    case "PageDown":
      return clamp(index + PAGE);
    case "PageUp":
      return clamp(index - PAGE);
    default:
      return null;
  }
}
