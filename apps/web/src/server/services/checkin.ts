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
// - Home's banner (`checkInBannerOf`, the month summary's `checkIn`): the
//   shared rule, `checkInBanner` for the week `checkInWeek` reviews (from the
//   weekly reminder's day and time, on or off, to the end of the Monday
//   after, for a week not done that didn't end before setup, in Paris time).
//   Its `spent` is the engine's.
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
  checkInBanner,
  checkInDoneRequestSchema,
  checkInQuerySchema,
  checkInWeek,
  type DateRange,
  type IsoDate,
  type MonthInput,
  type MonthStartRule,
  newId,
  POCKET_TIME_ZONE,
  type Transaction,
  todayIn,
  type WeekReview,
  weekOf,
  weekReview,
} from "@pocket/shared";
import type { z } from "zod";
import { type DbOrTx, validate } from "@/server/api";
import { accountOf } from "./accounts";
import { ensureAutomaticLogged } from "./automatic";
import { balanceOfAccount, loadBalanceInputs } from "./balances";
import { CACHED_MONTHS_BEFORE } from "./bootstrap";
import { loadWithRules } from "./months";
import { requireRules } from "./settings";
import {
  transactionsCountingAfter,
  transactionsDatedBetween,
  transactionsForMonths,
  transactionsOnInstalmentLines,
} from "./transactions";

const { accounts, checkIns } = schema;

/** Bootstrap's check-ins: this week's and the seven before (Phase 6 plan, K1). */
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
 * The clock Home's banner reads: `now`, or, when `today` is pinned
 * (`POCKET_TODAY`, tests and the emulator) to another day than `now`'s in
 * Paris, `today` at `now`'s Paris time of day. The shared `checkInBanner`
 * reads its day from the clock, so a pinned day must be in it.
 */
export function clockOn(today: IsoDate, now: Date): Date {
  if (todayIn(POCKET_TIME_ZONE, now) === today) return now;
  const ms = now.getTime() % 1000;
  const time = (parisWallMs(now) % 86_400_000) + ms;
  const wall = Date.parse(`${today}T00:00:00.000Z`) + time;
  // The instant whose Paris wall clock is `wall`: guess with now's offset,
  // then correct with the offset at the guess (a DST change between them).
  const offsetAt = (at: number) =>
    parisWallMs(new Date(at)) - (at - (((at % 1000) + 1000) % 1000));
  let instant = wall - offsetAt(now.getTime());
  instant = wall - offsetAt(instant);
  return new Date(instant);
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
      return {
        ...review,
        balanceCheck: await balanceCheckOf(tx, review.balanceCheck),
        doneAt: await doneAtOf(tx, week.start),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/**
 * The balance step's account and its balance (weekly-check-in.md § Data:
 * the default account's balance in Pocket). The engine has no settings and
 * only the cached months' rows, so its guess (the first open current
 * account) is replaced: `settings.defaultAccountId`, else the engine's
 * account, with the balance the accounts list shows (every row).
 */
async function balanceCheckOf(
  db: DbOrTx,
  guess: WeekReview["balanceCheck"],
): Promise<WeekReview["balanceCheck"]> {
  const settings = await db.query.settings.findFirst();
  const id = settings?.defaultAccountId ?? guess?.accountId ?? null;
  if (id === null) return null;
  const [account] = await db
    .select()
    .from(accounts)
    .where(sql`${accounts.id} = ${id}`);
  if (!account) return null;
  return {
    accountId: account.id,
    balance: balanceOfAccount(accountOf(account), await loadBalanceInputs(db)),
  };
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
  const done = await recentCheckIns(db, today);
  const clock = clockOn(today, now);
  const week = checkInWeek(today, clock, done);
  // Due at this hour at all? Asked with a placeholder before the engine runs.
  const due = checkInBanner(
    settings.reminders,
    done,
    clock,
    { week, spent: 0 },
    setupDay,
  );
  if (due === null) return null;
  const { input, next } = await loadCheckInInputs(db, rules, week, today);
  const { spent } = weekReview(input, week, today, next);
  return checkInBanner(
    settings.reminders,
    done,
    clock,
    { week, spent },
    setupDay,
  );
}
