// Ahead's data from the local state: what `load-ahead.ts` reads (the
// service `ahead.ts`'s getAhead and getAheadYear, on today's month's input,
// which locally holds every row, the loans' and the past months' among
// them). Pure.
import type { AheadResponse, AheadYearResponse } from "../api/ahead";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import {
  comingMonths,
  milestones,
  yearGrid,
  yearGridColumns,
} from "../engine/projection";
import type { MonthInput } from "../engine/types";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import { firstBudgetMonth } from "./rows";
import { invalid, type Refusal, rulesOf } from "./support";

export const MAX_AHEAD_COUNT = 60;

const yearOf = (month: MonthKey) => Number(month.slice(0, 4));

/** GET ahead: `count` months from `from` (default: the month after today's); 400 out of range. */
export function aheadOf(
  state: LocalState,
  query: { from?: MonthKey; count?: number },
  today: IsoDate,
): AheadResponse | Refusal | null {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const count = query.count ?? 12;
  if (count < 1 || count > MAX_AHEAD_COUNT)
    return invalid(SCHEMA_MESSAGES.invalidRequest);
  const current = budgetMonthOf(today, rules);
  const from = query.from ?? addMonths(current, 1);
  if (from < current) return invalid(SCHEMA_MESSAGES.invalidRequest);
  const ctx = monthInputWithRules(state, rules, current);
  return comingOf(ctx, from, count, today);
}

function comingOf(
  ctx: MonthInput,
  from: MonthKey,
  count: number,
  today: IsoDate,
) {
  return {
    months: comingMonths(ctx, from, count, today),
    milestones: milestones(ctx, from, count, today),
  };
}

/** A year's grid over today's month's input. */
function gridOf(
  ctx: MonthInput,
  year: number,
  today: IsoDate,
): AheadYearResponse {
  return {
    year,
    columns: yearGridColumns(ctx, year, today),
    rows: yearGrid(ctx, year, today),
  };
}

/** GET ahead/year: a year's grid, from the first month's year to the one 12 months ahead; 400 outside. */
export function aheadYearOf(
  state: LocalState,
  query: { year?: number },
  today: IsoDate,
): AheadYearResponse | Refusal | null {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const year = query.year ?? yearOf(current);
  if (
    year < yearOf(firstBudgetMonth(rules)) ||
    year > yearOf(addMonths(current, 12))
  ) {
    return invalid(SCHEMA_MESSAGES.invalidRequest);
  }
  return gridOf(monthInputWithRules(state, rules, current), year, today);
}

export type AheadBundle = {
  today: IsoDate;
  current: MonthKey;
  input: MonthInput;
  ahead: AheadResponse;
  /** Every year from the first month's to the one 12 months ahead. */
  years: AheadYearResponse[];
} | null;

/** Null before setup's start day or with no active line (`loadWorld`). */
export function aheadBundle(
  state: LocalState,
  options: Parameters<typeof aheadBundleOnce>[1],
): AheadBundle {
  return inReadScope(state, () => aheadBundleOnce(state, options));
}

// aheadBundle, outside its read scope.
function aheadBundleOnce(
  state: LocalState,
  { today }: { today: IsoDate },
): AheadBundle {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const input = monthInputWithRules(state, rules, current);
  if (input.lines.every((l) => l.archivedAt !== null)) return null;
  // One input for the coming months and every year (Phase 7, F1): each
  // used to derive it again, the late changes of every closed month with it.
  const ahead = comingOf(input, addMonths(current, 1), 12, today);
  const years: AheadYearResponse[] = [];
  const last = addMonths(current, 12);
  for (let y = yearOf(firstBudgetMonth(rules)); y <= yearOf(last); y++) {
    years.push(gridOf(input, y, today));
  }
  return { today, current, input, ahead, years };
}
