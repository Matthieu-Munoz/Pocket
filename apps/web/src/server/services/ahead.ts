// The months ahead and the year grid (roadmap §2.4 ahead; phase 5 plan, Task
// AH1 and Outcome of wave 5a; docs/design/screens/ahead.md § Data).
//
// The engine's projections start from today's balances, so their context is
// always the MonthInput of today's month (`loadMonthInput` of
// `budgetMonthOf(today)`), widened with:
// - every row of the loans' payment lines and every adjustment on a loan
//   account, whatever month it counts for: `loanRemaining` reads them all,
//   and the month input holds only today's month and week;
// - for the year grid, every row counting for the year's budget months, read
//   in one query.
// A `from` before today's month would make the engine throw a RangeError:
// it is a 400 here, never a 500.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type AheadResponse,
  type AheadYearResponse,
  addMonths,
  budgetMonthOf,
  comingMonths,
  type IsoDate,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  milestones,
  SCHEMA_MESSAGES,
  type Transaction,
  yearGrid,
  yearGridColumns,
} from "@pocket/shared";
import { type DbOrTx, invalid } from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { firstBudgetMonth, loadWithRules } from "./months";
import { requireRules } from "./settings";
import { transactionsForMonths } from "./transactions";

const { transactions, lines, accounts } = schema;

/** Coming months asked for at most (GET ahead's `count`). */
export const MAX_AHEAD_COUNT = 60;

const READ = {
  isolationLevel: "repeatable read",
  accessMode: "read only",
} as const;

/** Every row a loan's remaining reads: its payment lines' rows and the adjustments on it. */
async function loanRows(db: DbOrTx): Promise<Transaction[]> {
  const rows = await db
    .select()
    .from(transactions)
    .where(
      sql`${transactions.lineId} in (select ${lines.id} from ${lines} where ${lines.loanAccountId} is not null)
        or (${transactions.type} = 'adjustment' and ${transactions.accountId} in (select ${accounts.id} from ${accounts} where ${accounts.kind} = 'loan'))`,
    );
  // Tags don't move money: the formulas never read them.
  return rows.map((r) => ({ ...r, tags: [] }));
}

/** `input` with `more` rows added, each row once. */
function withRows(input: MonthInput, more: Transaction[]): MonthInput {
  const ids = new Set(input.transactions.map((t) => t.id));
  const extra = more.filter((t) => {
    if (ids.has(t.id)) return false;
    ids.add(t.id);
    return true;
  });
  return { ...input, transactions: [...input.transactions, ...extra] };
}

/**
 * The projections' context: today's month input, with every loan row and the
 * rows counting for `months` (the year grid's).
 */
export async function loadAheadContext(
  db: DbOrTx,
  rules: MonthStartRule[],
  today: IsoDate,
  months: MonthKey[] = [],
): Promise<MonthInput> {
  const input = await loadWithRules(
    db,
    rules,
    budgetMonthOf(today, rules),
    today,
  );
  const more = [
    ...(await loanRows(db)),
    ...(await transactionsForMonths(db, months, rules)),
  ];
  return withRows(input, more);
}

/** GET ahead: `count` coming months from `from` (default: the month after today's, 12). */
export async function getAhead(
  db: Db,
  query: { from?: MonthKey; count?: number },
  today: IsoDate,
): Promise<AheadResponse> {
  const count = query.count ?? 12;
  if (count < 1 || count > MAX_AHEAD_COUNT) {
    throw invalid(SCHEMA_MESSAGES.invalidRequest);
  }
  // Automatic entries due by today first, so today's balances count them.
  await ensureAutomaticLogged(db, today);
  return db.transaction(async (tx) => {
    const rules = await requireRules(tx);
    const current = budgetMonthOf(today, rules);
    const from = query.from ?? addMonths(current, 1);
    if (from < current) throw invalid(SCHEMA_MESSAGES.invalidRequest);
    const ctx = await loadAheadContext(tx, rules, today);
    return {
      months: comingMonths(ctx, from, count, today),
      milestones: milestones(ctx, from, count, today),
    };
  }, READ);
}

/** The year's budget months: janvier to décembre (month keys, not dates). */
function monthsOf(year: number): MonthKey[] {
  return Array.from(
    { length: 12 },
    (_, i) => `${year}-${String(i + 1).padStart(2, "0")}` as MonthKey,
  );
}

const yearOf = (month: MonthKey) => Number(month.slice(0, 4));

/**
 * GET ahead/year: the year grid's columns and rows (default: today's month's
 * year). A year before the first month's, or past the 12 months after
 * today's (GET months' last), is a 400.
 */
export async function getAheadYear(
  db: Db,
  query: { year?: number },
  today: IsoDate,
): Promise<AheadYearResponse> {
  await ensureAutomaticLogged(db, today);
  return db.transaction(async (tx) => {
    const rules = await requireRules(tx);
    const current = budgetMonthOf(today, rules);
    const year = query.year ?? yearOf(current);
    if (
      year < yearOf(firstBudgetMonth(rules)) ||
      year > yearOf(addMonths(current, 12))
    ) {
      throw invalid(SCHEMA_MESSAGES.invalidRequest);
    }
    const past = monthsOf(year).filter((m) => m <= current);
    const ctx = await loadAheadContext(tx, rules, today, past);
    return {
      year,
      columns: yearGridColumns(ctx, year, today),
      rows: yearGrid(ctx, year, today),
    };
  }, READ);
}
