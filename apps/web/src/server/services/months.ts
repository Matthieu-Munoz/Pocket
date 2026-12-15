// Months and the Home bundle (roadmap §2.3 MonthInput, §2.4 months; phase 3
// plan, Task A1 and Decisions).
//
// - `loadMonthInput` builds the engine's MonthInput from the database: the
//   plan whole (archived rows included, overrides with their `updatedAt`, so
//   a moved extra shows on its week), and the transactions that count for the
//   month, soft-deleted ones included (a deleted automatic entry is never
//   logged again), plus the rows dated in the month's week nearest to today,
//   whichever month they count for (a week straddling two budget months).
// - The first budget month is the earliest `month_start_rules.fromMonth`;
//   `GET months` lists from it to 12 months after the current one.
// - A month is closed when it has a close that wasn't reopened. Its late
//   change is the sum of the `lateChange` carried entries it sent on (null
//   when none).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type CarriedEntry,
  type Cents,
  dueItems,
  type Id,
  type IsoDate,
  leftToSpend,
  lineProgress,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  type MonthSummary,
  type MonthsListResponse,
  monthClosedMessage,
  planFor,
  planSummary,
  potCovered,
  type UnplannedSummary,
  weekOf,
} from "@pocket/shared";
import { conflict, type DbOrTx, listOrder, notFound } from "@/server/api";
// automatic.ts reads month inputs from here too; both use the other only inside functions.
import { accountOf } from "./accounts";
import { ensureAutomaticLogged } from "./automatic";
import { withPotBalances } from "./balances";
// checkin.ts reads month inputs from here; both use the other only inside functions.
import { checkInBannerOf } from "./checkin";
import { requireRules } from "./settings";
import { countedMonth, transactionsForMonths } from "./transactions";

const {
  accounts,
  pots,
  groups,
  lines,
  lineOverrides,
  pendingTransfers,
  carriedEntries,
  monthCloses,
} = schema;

/**
 * The owner's overrides for one month (the close's skipped rows read the
 * usual amount a skip replaced from them, as Android reads its cache).
 */
export async function listMonthOverrides(
  db: DbOrTx,
  month: MonthKey,
): Promise<{ lineId: Id; month: MonthKey; amount: Cents }[]> {
  const rows = await db
    .select()
    .from(lineOverrides)
    .where(sql`${lineOverrides.month} = ${month}`);
  return rows.map((r) => ({
    lineId: r.lineId as Id,
    month: r.month as MonthKey,
    amount: r.amount,
  }));
}

/** The first budget month: the earliest rule's (rules come oldest first). */
export function firstBudgetMonth(rules: MonthStartRule[]): MonthKey {
  const first = rules[0];
  if (!first) throw new Error("No month start rule");
  return first.fromMonth;
}

/** Today, or the range's day nearest to it (the engine's week for a month that doesn't hold today). */
function nearestDay(range: { start: IsoDate; end: IsoDate }, today: IsoDate) {
  if (today < range.start) return range.start;
  if (today > range.end) return range.end;
  return today;
}

/**
 * The engine's input for `month`, as of `today` (which decides the week whose
 * rows come along). 409 `setupNotStarted` before setup's start day.
 */
export async function loadMonthInput(
  db: DbOrTx,
  month: MonthKey,
  today: IsoDate,
): Promise<MonthInput> {
  const rules = await requireRules(db);
  return loadWithRules(db, rules, month, today);
}

/** `loadMonthInput` with the rules already read (they decide the month's dates). */
export async function loadWithRules(
  db: DbOrTx,
  rules: MonthStartRule[],
  month: MonthKey,
  today: IsoDate,
): Promise<MonthInput> {
  const range = budgetMonthRange(month, rules);
  const week = weekOf(nearestDay(range, today));
  // The week spans at most the month and one neighbour: read those months'
  // rows and keep the month's own and the week's.
  const months = [
    ...new Set([
      budgetMonthOf(week.start, rules),
      month,
      budgetMonthOf(week.end, rules),
    ]),
  ];
  const rows = await transactionsForMonths(db, months, rules);
  const transactions = rows.filter(
    (tx) =>
      countedMonth(tx, rules) === month ||
      (tx.date >= week.start && tx.date <= week.end),
  );

  return {
    month,
    range,
    rules,
    groups: await db
      .select()
      .from(groups)
      .orderBy(...listOrder(groups)),
    lines: await db
      .select()
      .from(lines)
      .orderBy(...listOrder(lines)),
    overrides: await db
      .select()
      .from(lineOverrides)
      .orderBy(lineOverrides.lineId, lineOverrides.month),
    transactions,
    carried: await listCarried(db),
    pendingTransfers: await db
      .select()
      .from(pendingTransfers)
      .orderBy(pendingTransfers.createdAt, pendingTransfers.id),
    // Balances over every row: `transactions` holds only the month's and the week's.
    pots: await withPotBalances(
      db,
      await db
        .select()
        .from(pots)
        .orderBy(...listOrder(pots)),
    ),
    accounts: (
      await db
        .select()
        .from(accounts)
        .orderBy(...listOrder(accounts))
    ).map(accountOf),
    closes: await listCloses(db),
  };
}

/** The entries carried into `month`, open or closed (a rollover line's carry, a leftover, a late change). */
export function listCarriedInto(
  db: DbOrTx,
  month: MonthKey,
): Promise<CarriedEntry[]> {
  return db
    .select()
    .from(carriedEntries)
    .where(sql`${carriedEntries.intoMonth} = ${month}`)
    .orderBy(carriedEntries.createdAt);
}

function listCarried(db: DbOrTx): Promise<CarriedEntry[]> {
  return db
    .select()
    .from(carriedEntries)
    .orderBy(carriedEntries.intoMonth, carriedEntries.createdAt);
}

/**
 * A `month_closes` row as the domain's close. The legacy store never froze
 * late changes, so `lateChangesIn` is always `{}`: local-first's import
 * rebuilds them from the carried entries.
 */
export function legacyClose(row: typeof monthCloses.$inferSelect): MonthClose {
  return { ...row, lateChangesIn: {} };
}

async function listCloses(db: DbOrTx): Promise<MonthClose[]> {
  const rows = await db.select().from(monthCloses).orderBy(monthCloses.month);
  return rows.map(legacyClose);
}

/** The month's close that wasn't reopened, if any. */
function activeClose(
  closes: MonthClose[],
  month: MonthKey,
): MonthClose | undefined {
  return closes.find((c) => c.month === month && c.reopenedAt === null);
}

/** Whether `month` has a close that wasn't reopened (skip and move refuse it). */
export async function isMonthClosed(
  db: DbOrTx,
  month: MonthKey,
): Promise<boolean> {
  const [row] = await db
    .select({ id: monthCloses.id })
    .from(monthCloses)
    .where(
      sql`${monthCloses.month} = ${month} and ${monthCloses.reopenedAt} is null`,
    )
    .limit(1);
  return row !== undefined;
}

/**
 * 409 _Novembre est clôturé : ses montants ne changeront pas._ when `month`
 * is closed: skip and move money can't change a closed month's plan.
 */
export async function refuseClosedMonth(
  db: DbOrTx,
  month: MonthKey,
): Promise<void> {
  if (await isMonthClosed(db, month)) throw conflict(monthClosedMessage(month));
}

/** _Modifié après clôture_: the late changes `month` sent on; null when none. */
function lateChangeOf(carried: CarriedEntry[], month: MonthKey): Cents | null {
  const late = carried.filter(
    (c) => c.reason === "lateChange" && c.fromMonth === month,
  );
  return late.length === 0 ? null : late.reduce((s, c) => s + c.amount, 0);
}

/** GET months: the first budget month to 12 after today's, with dates and status. */
export async function listMonths(
  db: DbOrTx,
  today: IsoDate,
): Promise<MonthsListResponse> {
  const rules = await requireRules(db);
  const closes = await listCloses(db);
  const carried = await listCarried(db);
  const current = budgetMonthOf(today, rules);
  const last = addMonths(current, 12);
  const months: MonthsListResponse["months"] = [];
  for (let m = firstBudgetMonth(rules); m <= last; m = addMonths(m, 1)) {
    months.push({
      month: m,
      range: budgetMonthRange(m, rules),
      status: activeClose(closes, m) ? "closed" : "open",
      current: m === current,
      lateChange: lateChangeOf(carried, m),
    });
  }
  return { months };
}

/**
 * _Hors plan_: expenses − refunds with no line this month, and how many
 * expenses. A pot-paid expense counts only what its pot didn't cover
 * (`potCovered`, phase 4); one its pot covers whole isn't counted.
 */
function unplannedOf(input: MonthInput): UnplannedSummary {
  const lineIds = new Set(input.lines.map((l) => l.id));
  let amount = 0;
  let count = 0;
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null) continue;
    if (tx.lineId !== null && lineIds.has(tx.lineId)) continue;
    if (countedMonth(tx, input.rules) !== input.month) continue;
    if (tx.type === "expense") {
      const uncovered = tx.amount - potCovered(tx, input.pendingTransfers);
      if (uncovered <= 0) continue;
      amount += uncovered;
      count += 1;
    } else if (tx.type === "refund") {
      amount -= tx.amount;
    }
  }
  return { amount, count };
}

/**
 * GET months/:month/summary: the Home bundle. 404 for a month before the
 * first budget month; 409 `setupNotStarted` before setup's start day. Read
 * in one snapshot, so the figures agree with each other. With `now` (the
 * route, Home), `checkIn` is the check-in banner while it is due (Phase 6);
 * without, null.
 */
export async function getMonthSummary(
  db: Db,
  month: MonthKey,
  today: IsoDate,
  opts: { now?: Date } = {},
): Promise<MonthSummary> {
  // Automatic entries due by today first, so the figures count them as logged.
  await ensureAutomaticLogged(db, today);
  return db.transaction(
    async (tx) => {
      const rules = await requireRules(tx);
      if (month < firstBudgetMonth(rules)) throw notFound();
      const input = await loadWithRules(tx, rules, month, today);
      const close = activeClose(input.closes, month) ?? null;
      return {
        month,
        range: input.range,
        status: close ? "closed" : "open",
        current: month === budgetMonthOf(today, rules),
        today,
        figures: leftToSpend(input, today),
        plannedMargin: planSummary(planFor(month, input)).margin,
        lines: lineProgress(input, today),
        due: dueItems(input, today),
        unplanned: unplannedOf(input),
        close,
        lateChange: lateChangeOf(input.carried, month),
        checkIn: opts.now
          ? await checkInBannerOf(tx, rules, today, opts.now)
          : null,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
