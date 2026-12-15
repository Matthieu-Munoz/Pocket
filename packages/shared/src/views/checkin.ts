// The weekly check-in's data from the local state (the service
// `checkin.ts`): the review of a week, with the balance step's account read
// from the settings and its real balance, and Home's banner. Pure.

import type { WeekReview } from "../api/checkin";
import type { CheckInBanner } from "../api/months";
import type { CheckIn } from "../domain/habits";
import {
  addDays,
  type IsoDate,
  type MonthKey,
  POCKET_TIME_ZONE,
  todayIn,
} from "../domain/primitives";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type DateRange,
  type MonthStartRule,
  weekOf,
} from "../engine/calendar";
import { checkInBanner, checkInWeek, weekReview } from "../engine/checkin";
import type { MonthInput } from "../engine/types";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import { balanceInputs, balanceOfAccount } from "./rows";
import { rulesOf, settingsOf } from "./support";

/** Bootstrap's check-ins: this week's and the seven before. */
export const CHECK_INS_KEPT_WEEKS = 8;

/** `now`'s wall clock in Paris, as `Date.UTC` reads it (whole seconds). */
function parisWallMs(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
}

/**
 * The clock the banner reads: `now`, or, when `today` is pinned to another
 * day than `now`'s in Paris, `today` at `now`'s Paris time of day.
 */
export function clockOn(today: IsoDate, now: Date): Date {
  if (todayIn(POCKET_TIME_ZONE, now) === today) return now;
  const ms = now.getTime() % 1000;
  const time = (parisWallMs(now) % 86_400_000) + ms;
  const wall = Date.parse(`${today}T00:00:00.000Z`) + time;
  const offsetAt = (at: number) =>
    parisWallMs(new Date(at)) - (at - (((at % 1000) + 1000) % 1000));
  let instant = wall - offsetAt(now.getTime());
  instant = wall - offsetAt(instant);
  return new Date(instant);
}

/**
 * The engine's inputs for `week` as of `today`: today's month, and the other
 * months the review reaches: the week's own when it starts before today's (a
 * Monday that opens a budget month reviews the last one's end), and the next
 * when the week or the next one reaches it; both when today's month is short.
 */
export function checkInInputs(
  state: LocalState,
  rules: MonthStartRule[],
  week: DateRange,
  today: IsoDate,
): { input: MonthInput; next?: MonthInput; earlier?: MonthInput } {
  const month = budgetMonthOf(today, rules);
  const input = monthInputWithRules(state, rules, month);
  const other = (m: MonthKey): MonthInput => ({
    ...input,
    month: m,
    range: budgetMonthRange(m, rules),
  });
  const weekMonth = budgetMonthOf(week.start, rules);
  const earlier = weekMonth < month ? other(weekMonth) : undefined;
  const following = addMonths(month, 1);
  const nextWeekEnd = addDays(week.end, 7);
  const reaches =
    budgetMonthOf(week.end, rules) >= following ||
    budgetMonthOf(nextWeekEnd, rules) >= following;
  const next = reaches ? other(following) : undefined;
  // The engine reads one other month as `next`: the week's own alone, else the following one.
  if (!next) return earlier ? { input, next: earlier } : { input };
  return earlier ? { input, next, earlier } : { input, next };
}

/** The done check-ins from `CHECK_INS_KEPT_WEEKS` back to today's week, oldest first. */
export function recentCheckIns(state: LocalState, today: IsoDate): CheckIn[] {
  const from = addDays(weekOf(today).start, -7 * (CHECK_INS_KEPT_WEEKS - 1));
  return state
    .all("checkIn")
    .filter((c) => c.week >= from)
    .sort((a, b) => (a.week < b.week ? -1 : a.week > b.week ? 1 : 0));
}

/**
 * GET check-in: the review of the week holding `week` (default: today's).
 * Null before setup's start day.
 */
export function checkInReviewOf(
  state: LocalState,
  { today, week: day }: { today: IsoDate; week?: IsoDate },
): WeekReview | null {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const week = weekOf(day ?? today);
  const { input, next, earlier } = checkInInputs(state, rules, week, today);
  const review = weekReview(input, week, today, next, earlier);
  // The balance step: the settings' default account, else the engine's guess, with its real balance.
  const id =
    settingsOf(state)?.defaultAccountId ??
    review.balanceCheck?.accountId ??
    null;
  const account = id === null ? undefined : state.get("account", id);
  return {
    ...review,
    balanceCheck: account
      ? {
          accountId: account.id,
          balance: balanceOfAccount(account, balanceInputs(state)),
        }
      : null,
    doneAt:
      state.all("checkIn").find((c) => c.week === week.start)?.doneAt ?? null,
  };
}

/** Home's banner: the week to review and what it spent, or null (before setup, outside its hours, done). */
export function checkInBannerOf(
  state: LocalState,
  today: IsoDate,
  now: Date,
): CheckInBanner | null {
  const settings = settingsOf(state);
  const rules = rulesOf(state);
  if (!settings || settings.setupDoneAt === null || rules.length === 0)
    return null;
  const setupDay = todayIn(POCKET_TIME_ZONE, new Date(settings.setupDoneAt));
  const done = recentCheckIns(state, today);
  const clock = clockOn(today, now);
  const week = checkInWeek(today, clock, done);
  const due = checkInBanner(
    settings.reminders,
    done,
    clock,
    { week, spent: 0 },
    setupDay,
  );
  if (due === null) return null;
  const { input, next, earlier } = checkInInputs(state, rules, week, today);
  const { spent } = weekReview(input, week, today, next, earlier);
  return checkInBanner(
    settings.reminders,
    done,
    clock,
    { week, spent },
    setupDay,
  );
}

export type CheckInBundle = {
  review: WeekReview;
  /** Home's banner at `now`, null without a clock. */
  banner: CheckInBanner | null;
} | null;

/** The check-in screen's data; null before setup's start day. */
export function checkInBundle(
  state: LocalState,
  options: Parameters<typeof checkInBundleOnce>[1],
): CheckInBundle {
  return inReadScope(state, () => checkInBundleOnce(state, options));
}

// checkInBundle, outside its read scope.
function checkInBundleOnce(
  state: LocalState,
  { today, week, now }: { today: IsoDate; week?: IsoDate; now?: string },
): CheckInBundle {
  const review = checkInReviewOf(state, { today, week });
  if (!review) return null;
  return {
    review,
    banner:
      now === undefined ? null : checkInBannerOf(state, today, new Date(now)),
  };
}
