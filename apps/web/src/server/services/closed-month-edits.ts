// The closed-month edit log (Phase 6 plan, Decisions: the closed-month edit
// log; docs/design/screens/month-close.md § Late transactions): one row per
// closed month a transaction write touches, written beside
// `carryLateChanges` in the write's database transaction, so _Ajoutée après
// clôture_ can still list an operation that left the month. A reopen deletes
// the month's rows; bootstrap carries those of its months.
import "server-only";
import { schema, sql } from "@pocket/db";
import type { ClosedMonthEdit, MonthKey } from "@pocket/shared";
import type { DbOrTx } from "@/server/api";

const { closedMonthEdits } = schema;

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
