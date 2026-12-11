// The weekly check-in (docs/spec/02-concepts.md#weekly-check-in,
// docs/design/screens/weekly-check-in.md). Implemented in Phase 6 (check-in).
import type { IsoDate } from "../domain/primitives";
import type { DateRange } from "./calendar";
import { notImplemented } from "./stub";
import type { MonthInput, WeekReview } from "./types";

/**
 * The week's spending, weekly lines, hors plan to tidy, next week's due items,
 * the month in one line and the balance check. `input` is the budget month
 * `today` falls in; `next` is the following budget month's input, passed when
 * the week or next week reaches it (Phase 6 plan, K1: a week straddling two
 * budget months).
 */
export function weekReview(
  input: MonthInput,
  week: DateRange,
  today: IsoDate,
  next?: MonthInput,
): WeekReview {
  return notImplemented("checkin.weekReview", input, week, today, next);
}
