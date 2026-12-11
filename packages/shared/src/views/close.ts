// The close's data from the local state (the service `close.ts`,
// getClosePreview, and the web's `load-close.ts`).
import type { ClosePreview } from "../api/close";
import type { MonthClose } from "../domain/months";
import {
  type IsoDate,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { closePreview, liveClose } from "../engine/close";
import { monthName } from "../format/dates";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "./month-input";
import { firstBudgetMonth, requireRules } from "./rows";
import { conflict, isRefusal, notFound, type Refusal } from "./support";

const capitalized = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** _Décembre se termine le 4 janvier._ (09-content § Month close). */
export function monthNotOverText(
  month: MonthKey,
  rules: MonthStartRule[],
): string {
  const [, m] = parseMonthKey(month);
  const [, endMonth, day] = parseIsoDate(budgetMonthRange(month, rules).end);
  const date = `${day === 1 ? "1er" : day} ${monthName(endMonth, "long")}`;
  return `${capitalized(monthName(m, "long"))} se termine le ${date}.`;
}

/**
 * The month to close before `month` (null: none). 404 before the first
 * month; 409 for today's month or a later one (_Décembre se termine le
 * 4 janvier._).
 */
export function closeFirstOf(
  rules: MonthStartRule[],
  closes: MonthClose[],
  month: MonthKey,
  today: IsoDate,
): MonthKey | null | Refusal {
  const first = firstBudgetMonth(rules);
  if (month < first) return notFound();
  if (month >= budgetMonthOf(today, rules)) {
    return conflict(monthNotOverText(month, rules));
  }
  for (let m = first; m < month; m = addMonths(m, 1)) {
    if (!liveClose(closes, m)) return m;
  }
  return null;
}

/** `GET months/:month/close`: the snapshot the close would store, step 1's due items, the month to close first. */
export function closePreviewOf(
  state: LocalState,
  month: MonthKey,
  today: IsoDate,
): ClosePreview | Refusal {
  const rules = requireRules(state);
  if (isRefusal(rules)) return rules;
  const input = monthInputWithRules(state, rules, month);
  const closeFirst = closeFirstOf(rules, input.closes, month, today);
  if (isRefusal(closeFirst)) return closeFirst;
  return { ...closePreview(input, []), closeFirst };
}

/** The shape `load-close.ts` (with the month's overrides) returns today; Task P3 pins it. */
export type CloseBundle = unknown;

export function closeBundle(
  _state: LocalState,
  _args: { today: IsoDate; month: MonthKey },
): CloseBundle {
  throw new Error("not implemented");
}
