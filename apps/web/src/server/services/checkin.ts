// The weekly check-in on the server (Phase 6 plan, Decisions: a week's
// check-in is stored, which week and the banner, the engine takes the next
// budget month; docs/design/screens/weekly-check-in.md).
//
// - `GET check-in` hands the engine (`weekReview`) the budget month today
//   falls in, with the rows the phone caches (the 13 months up to today's,
//   those counting for a later month, every instalment line's) plus any row
//   dated in the reviewed week or the next, so the server's figures and the
//   phone's agree. `next`, the following budget month's input, is passed
//   when the reviewed week or next week reaches it (a week straddling two
//   budget months). `doneAt` comes from `check_ins`.
// - `POST check-in/done` (and sync kind `checkIn.done`) stores the week's
//   Monday once: a second _Terminer_, from either app, keeps the first
//   `doneAt`.
// - Home's banner (`checkInBannerOf`, the month summary's `checkIn`): from
//   the weekly reminder's day and time (`settings.reminders`, on or off) to
//   the end of the Monday after, for a week not done that didn't end before
//   setup, in Paris time. Its `spent` is the engine's.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  addDays,
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type CheckIn,
  type CheckInBanner,
  type CheckInDoneRequest,
  type CheckInQuery,
  checkInDoneRequestSchema,
  checkInQuerySchema,
  type DateRange,
  type IsoDate,
  isoWeekday,
  type MonthInput,
  type MonthStartRule,
  newId,
  POCKET_TIME_ZONE,
  type Reminders,
  type Transaction,
  todayIn,
  type WeekReview,
  weekOf,
  weekReview,
} from "@pocket/shared";
import type { z } from "zod";
import { type DbOrTx, validate } from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { CACHED_MONTHS_BEFORE } from "./bootstrap";
import { loadWithRules } from "./months";
import { requireRules } from "./settings";
import {
  transactionsCountingAfter,
  transactionsDatedBetween,
  transactionsForMonths,
  transactionsOnInstalmentLines,
} from "./transactions";

const { checkIns } = schema;

/** Bootstrap's check-ins: this week's and the seven before (Phase 6 plan, K1). */
export const CHECK_INS_KEPT_WEEKS = 8;

/** `now` as Paris wall time, `HH:MM` (the reminders' `weeklyTime` format). */
export function parisTime(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("hour")}:${get("minute")}`;
}

/**
 * The week (its Monday) Home's banner is for at `today`, `time` (Paris), or
 * null: the week whose reminder moment (`weeklyDay` at `weeklyTime`) has
 * passed, until the end of the Monday after; last week first on a Monday.
 * Never a week in `done`, nor one that ended before `setupDay`.
 */
export function bannerWeek(
  reminders: Pick<Reminders, "weeklyDay" | "weeklyTime">,
  done: ReadonlySet<IsoDate>,
  setupDay: IsoDate,
  today: IsoDate,
  time: string,
): IsoDate | null {
  const monday = weekOf(today).start;
  const candidates: IsoDate[] = [];
  // Last week's banner lasts to the end of Monday.
  if (isoWeekday(today) === 1) candidates.push(addDays(monday, -7));
  const reminderDay = addDays(monday, reminders.weeklyDay - 1);
  if (
    today > reminderDay ||
    (today === reminderDay && time >= reminders.weeklyTime)
  ) {
    candidates.push(monday);
  }
  return (
    candidates.find((w) => !done.has(w) && addDays(w, 6) >= setupDay) ?? null
  );
}

/** The engine's inputs for `week`, read as of `today` (see the header). */
export async function loadCheckInInputs(
  db: DbOrTx,
  rules: MonthStartRule[],
  week: DateRange,
  today: IsoDate,
): Promise<{ input: MonthInput; next?: MonthInput }> {
  const month = budgetMonthOf(today, rules);
  const base = await loadWithRules(db, rules, month, today);
  const months = [];
  for (let n = CACHED_MONTHS_BEFORE; n >= 0; n--) {
    months.push(addMonths(month, -n));
  }
  const nextWeekEnd = addDays(week.end, 7);
  const rows = [
    ...(await transactionsCountingAfter(db, month)),
    ...(await transactionsForMonths(db, months, rules)),
    ...(await transactionsOnInstalmentLines(db)),
    ...(await transactionsDatedBetween(db, week.start, nextWeekEnd)),
  ];
  const byId = new Map<string, Transaction>();
  for (const row of rows) if (!byId.has(row.id)) byId.set(row.id, row);
  const input: MonthInput = { ...base, transactions: [...byId.values()] };

  const following = addMonths(month, 1);
  const reaches =
    budgetMonthOf(week.end, rules) >= following ||
    budgetMonthOf(nextWeekEnd, rules) >= following;
  if (!reaches) return { input };
  return {
    input,
    next: {
      ...input,
      month: following,
      range: budgetMonthRange(following, rules),
    },
  };
}

async function doneAtOf(db: DbOrTx, monday: IsoDate) {
  const [row] = await db
    .select({ doneAt: checkIns.doneAt })
    .from(checkIns)
    .where(sql`${checkIns.week} = ${monday}`);
  return row?.doneAt ?? null;
}

/**
 * GET check-in: the review of the week holding `query.week` (default: today's
 * week). 409 `setupNotStarted` before setup's start day. One snapshot.
 */
export async function getCheckIn(
  db: DbOrTx,
  query: CheckInQuery,
  opts: { today: IsoDate },
): Promise<WeekReview> {
  const parsed = validate(checkInQuerySchema, query);
  const week = weekOf(parsed.week ?? opts.today);
  // Automatic entries due by today first, as Home counts them.
  await ensureAutomaticLogged(db, opts.today);
  return db.transaction(
    async (tx) => {
      const rules = await requireRules(tx);
      const { input, next } = await loadCheckInInputs(
        tx,
        rules,
        week,
        opts.today,
      );
      const review = weekReview(input, week, opts.today, next);
      return { ...review, doneAt: await doneAtOf(tx, week.start) };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/**
 * POST check-in/done and sync `checkIn.done`: the week (any of its days)
 * stored as its Monday, `doneAt` = `now` the first time; later calls answer
 * the stored row unchanged.
 */
export async function markCheckInDone(
  db: DbOrTx,
  input: z.input<typeof checkInDoneRequestSchema>,
  opts: { now: Date },
): Promise<CheckIn> {
  const body: CheckInDoneRequest = validate(checkInDoneRequestSchema, input);
  const monday = weekOf(body.week).start;
  const at = opts.now.toISOString();
  await db
    .insert(checkIns)
    .values({
      id: newId(),
      week: monday,
      doneAt: at,
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoNothing({ target: checkIns.week });
  const [row] = await db
    .select()
    .from(checkIns)
    .where(sql`${checkIns.week} = ${monday}`);
  if (!row) throw new Error(`No check-in for ${monday}`);
  return row;
}

/** Bootstrap's check-ins: the weeks from `CHECK_INS_KEPT_WEEKS` back to today's, oldest first. */
export function recentCheckIns(db: DbOrTx, today: IsoDate): Promise<CheckIn[]> {
  const from = addDays(weekOf(today).start, -7 * (CHECK_INS_KEPT_WEEKS - 1));
  return db
    .select()
    .from(checkIns)
    .where(sql`${checkIns.week} >= ${from}`)
    .orderBy(checkIns.week);
}

/**
 * The month summary's `checkIn`: the banner's week and what it spent, or
 * null (before setup, outside the banner's hours, done). `today` is the
 * caller's (it may be pinned); the time of day is `now`'s, in Paris.
 */
export async function checkInBannerOf(
  db: DbOrTx,
  rules: MonthStartRule[],
  today: IsoDate,
  now: Date,
): Promise<CheckInBanner | null> {
  // Read only: the summary's snapshot doesn't create the settings row.
  const settings = await db.query.settings.findFirst();
  if (!settings || settings.setupDoneAt === null) return null;
  const setupDay = todayIn(POCKET_TIME_ZONE, new Date(settings.setupDoneAt));
  const done = new Set(
    (await recentCheckIns(db, today)).map((c) => c.week as IsoDate),
  );
  const monday = bannerWeek(
    settings.reminders,
    done,
    setupDay,
    today,
    parisTime(now),
  );
  if (monday === null) return null;
  const week = weekOf(monday);
  const { input, next } = await loadCheckInInputs(db, rules, week, today);
  return { week: monday, spent: weekReview(input, week, today, next).spent };
}
