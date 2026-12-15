// The closed-month edit log (Phase 6 plan, Decisions: the closed-month edit
// log; docs/design/screens/month-close.md § Late transactions): one row per
// closed month a transaction write touches, written beside
// `carryLateChanges` in the write's database transaction, so _Ajoutée après
// clôture_ can still list an operation that left the month. Which rows is
// the shared rule's (`closedMonthEditsFor`, @pocket/shared): this file only
// loads the closed months and stores its answer. A reopen deletes
// the month's rows; bootstrap carries those of its months.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  type ClosedMonthEdit,
  closedMonthEditsFor,
  type LoggedTransaction,
  type MonthKey,
  type MonthStartRule,
  newId,
} from "@pocket/shared";
import type { DbOrTx } from "@/server/api";

const { closedMonthEdits, monthCloses } = schema;

type SQL = ReturnType<typeof sql>;

const list = (values: readonly unknown[]): SQL =>
  sql`(${sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  )})`;

/** The log's rows for `months`, oldest first. */
export async function closedMonthEditsOf(
  db: DbOrTx,
  months: readonly MonthKey[],
): Promise<ClosedMonthEdit[]> {
  if (months.length === 0) return [];
  return db
    .select()
    .from(closedMonthEdits)
    .where(sql`${closedMonthEdits.month} in ${list(months)}`)
    .orderBy(closedMonthEdits.createdAt, closedMonthEdits.id);
}

/** The months with a live close, for the log's rule. */
async function closedMonths(db: DbOrTx): Promise<MonthKey[]> {
  const rows = await db
    .select({ month: monthCloses.month })
    .from(monthCloses)
    .where(sql`${monthCloses.reopenedAt} is null`);
  return rows.map((r) => r.month);
}

/**
 * Logs one write of a transaction: the rows the shared rule
 * (`closedMonthEditsFor`) answers for the row `before` and `after` it and the
 * months closed now. Runs in the write's database transaction.
 */
export async function logClosedMonthEdits(
  db: DbOrTx,
  before: LoggedTransaction | null,
  after: LoggedTransaction | null,
  rules: MonthStartRule[],
): Promise<void> {
  const edits = closedMonthEditsFor(
    before,
    after,
    await closedMonths(db),
    // This database has no own month for an account: the budget's for every row.
    { rules, lines: [], accounts: [] },
  );
  if (edits.length === 0) return;
  await db
    .insert(closedMonthEdits)
    .values(edits.map((e) => ({ id: newId(), ...e })));
}

/** A reopen: the month's next close starts a new log. */
export async function deleteClosedMonthEdits(
  db: DbOrTx,
  month: MonthKey,
): Promise<void> {
  await db
    .delete(closedMonthEdits)
    .where(sql`${closedMonthEdits.month} = ${month}`);
}
