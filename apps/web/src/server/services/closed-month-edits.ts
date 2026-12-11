// The closed-month edit log (Phase 6 plan, Decisions: the closed-month edit
// log; docs/design/screens/month-close.md § Late transactions): one row per
// closed month a transaction write touches, written beside
// `carryLateChanges` in the write's database transaction, so _Ajoutée après
// clôture_ can still list an operation that left the month. A reopen deletes
// the month's rows; bootstrap carries those of its months.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  type ClosedMonthEdit,
  type ClosedMonthEditKind,
  type Id,
  type MonthKey,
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

/** One write's effect on a month: what the log records if the month is closed. */
export type MonthEdit = { month: MonthKey; kind: ClosedMonthEditKind };

/**
 * Logs `edits` of transaction `transactionId` for the months among them that
 * have a live close (an open month gets nothing), in the order given. Runs
 * in the write's database transaction.
 */
export async function logClosedMonthEdits(
  db: DbOrTx,
  transactionId: Id,
  edits: readonly MonthEdit[],
): Promise<void> {
  if (edits.length === 0) return;
  const closed = new Set(
    (
      await db
        .select({ month: monthCloses.month })
        .from(monthCloses)
        .where(
          sql`${monthCloses.month} in ${list(edits.map((e) => e.month))} and ${monthCloses.reopenedAt} is null`,
        )
    ).map((r) => r.month),
  );
  const rows = edits
    .filter((e) => closed.has(e.month))
    .map((e) => ({ id: newId(), month: e.month, kind: e.kind, transactionId }));
  if (rows.length > 0) await db.insert(closedMonthEdits).values(rows);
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
