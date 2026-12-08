// The weekly check-in (docs/spec/02-concepts.md#weekly-check-in,
// docs/design/screens/weekly-check-in.md). Implemented in Phase 6 (check-in).
import type { IsoDate } from "../domain/primitives";
import type { DateRange } from "./calendar";
import { notImplemented } from "./stub";
import type { MonthInput, WeekReview } from "./types";

/** The week's spending, weekly lines, hors plan to tidy, next week's due items and the balance check. */
export function weekReview(
  input: MonthInput,
  week: DateRange,
  today: IsoDate,
): WeekReview {
  return notImplemented("checkin.weekReview", input, week, today);
}
