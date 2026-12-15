// The check-in offline (Phase 6 plan, Decisions: The engine takes the next
// budget month, A week's check-in is stored; Task D1). Pure.
//
// The phone runs the engine's `weekReview` on its cache with the queue
// applied, with the arguments the server's `GET check-in?week=` passes: the
// budget month `today` falls in, the week holding `day`, and the other months
// the review reaches (a week straddling two budget months, an account with a
// month of its own): the shared `checkInMonths`. The engine leaves `doneAt` to the caller: the phone's
// check-ins (the bootstrap's, and the queued _Terminer_) give it.
import {
  budgetMonthOf,
  type CheckIn,
  checkInMonths,
  type DateRange,
  type IsoDate,
  type MonthInput,
  type WeekReview,
  weekOf,
  weekReview,
} from "@pocket/shared";
import { monthInputFor } from "./month-input";
import type { LocalData } from "./view";

export type CheckInInput = {
  /** The budget month `today` falls in. */
  input: MonthInput;
  /** Monday to Sunday. */
  week: DateRange;
  today: IsoDate;
  /** The other months the review reaches (`checkInMonths`). */
  others: MonthInput[];
};

/**
 * `weekReview`'s arguments from the phone's data, for the week holding `day`
 * (any day of it, as the route's `?week=`; default: today's week). Null before
 * setup has chosen a start day, or when the cache can't answer today's month.
 */
export function checkInInput(
  data: LocalData,
  today: IsoDate,
  day: IsoDate = today,
): CheckInInput | null {
  if (data.rules.length === 0) return null;
  const month = budgetMonthOf(today, data.rules);
  const input = monthInputFor(data, month, today);
  if (!input) return null;
  const week = weekOf(day);
  const others = checkInMonths(week, today, input).flatMap(
    (m) => monthInputFor(data, m, today) ?? [],
  );
  return { input, week, today, others };
}

/** When the week starting `monday` was marked done on the phone (the server's, or a queued _Terminer_), or null. */
export function checkInDoneAt(
  checkIns: readonly CheckIn[],
  monday: IsoDate,
): string | null {
  return checkIns.find((c) => c.week === monday)?.doneAt ?? null;
}

/**
 * _Le point de la semaine_ from the cache, offline as online: the engine's
 * review of the week holding `day`, with `doneAt` from the phone's
 * check-ins. Null before setup. `engine` is for tests.
 */
export function localWeekReview(
  data: LocalData,
  today: IsoDate,
  day: IsoDate = today,
  engine: typeof weekReview = weekReview,
): WeekReview | null {
  const args = checkInInput(data, today, day);
  if (!args) return null;
  const review = engine(args.input, args.week, args.today, ...args.others);
  return { ...review, doneAt: checkInDoneAt(data.checkIns, args.week.start) };
}
