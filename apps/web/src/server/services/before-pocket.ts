// Setup step 6: what already happened this month (docs/spec/02-concepts.md
// § First month after setup; docs/design/screens/setup.md § Step 6; phase 2
// plan, Decisions: before-Pocket entries).
//
// Each checked line and each day-to-day amount becomes a transaction with
// `beforePocket: true`, `source: "manual"`, dated today, counting for the
// current budget month, on `settings.defaultAccountId` (the schema needs an
// account; balances ignore before-Pocket entries). Income lines give
// `income`, every other line `expense`; `spent` without a line is hors plan.
// Calling it again replaces the month's previous before-Pocket entries, so
// the step can be redone. Calls run one at a time (a transaction-scoped
// advisory lock): two at once (a double click, a retry while the first is
// still running) would each delete before the other inserts and leave both
// sets of entries.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type BeforePocketRequest,
  type BeforePocketResponse,
  beforePocketRequestSchema,
  budgetMonthOf,
  budgetMonthRange,
  type Id,
  type IsoDate,
  newId,
} from "@pocket/shared";
import { notFound, validate } from "@/server/api";
import { ensureSettings, requireRules } from "./settings";

const { transactions, lines } = schema;

/** The advisory lock key that serializes setBeforePocket calls. */
const LOCK_KEY = "pocket.before-pocket";

export async function setBeforePocket(
  db: Db,
  input: BeforePocketRequest,
  opts: { today: IsoDate },
): Promise<BeforePocketResponse> {
  const body = validate(beforePocketRequestSchema, input);
  return db.transaction(async (tx) => {
    // Released at commit or rollback. Under READ COMMITTED each later
    // statement sees what the previous holder committed.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${LOCK_KEY}))`);
    const rules = await requireRules(tx);
    const { defaultAccountId } = await ensureSettings(tx);
    // Setup's account step sets it; without one there is nowhere to put them.
    if (!defaultAccountId) throw notFound();
    const month = budgetMonthOf(opts.today, rules);

    const lineIds = [
      ...new Set(
        [...body.lines, ...body.spent]
          .map((e) => e.lineId)
          .filter((id): id is Id => id !== null),
      ),
    ];
    const kinds = new Map<Id, string>();
    if (lineIds.length > 0) {
      const rows = await tx
        .select({ id: lines.id, kind: lines.kind })
        .from(lines)
        .where(
          sql`${lines.id} in (${sql.join(
            lineIds.map((id) => sql`${id}`),
            sql`, `,
          )})`,
        )
        .for("key share");
      for (const r of rows) kinds.set(r.id, r.kind);
      if (kinds.size !== lineIds.length) throw notFound();
    }

    const { start, end } = budgetMonthRange(month, rules);
    await tx
      .delete(transactions)
      .where(
        sql`${transactions.beforePocket} and (${transactions.countsFor} = ${month} or (${transactions.countsFor} is null and ${transactions.date} between ${start} and ${end}))`,
      );

    const entries = [
      ...body.lines.map((e) => ({
        lineId: e.lineId as Id | null,
        amount: e.amount,
        type:
          kinds.get(e.lineId) === "income"
            ? ("income" as const)
            : ("expense" as const),
      })),
      ...body.spent.map((e) => ({
        lineId: e.lineId,
        amount: e.amount,
        type: "expense" as const,
      })),
    ];
    if (entries.length === 0) return { transactions: [] };
    const ids = entries.map(() => newId());
    const rows = await tx
      .insert(transactions)
      .values(
        entries.map((e, i) => ({
          id: ids[i],
          ...e,
          date: opts.today,
          countsFor: month,
          accountId: defaultAccountId,
          beforePocket: true,
          source: "manual" as const,
          occurrenceMonth: null,
        })),
      )
      .returning();
    const byId = new Map(rows.map((r) => [r.id, r]));
    return {
      transactions: ids.map((id) => {
        const row = byId.get(id);
        if (!row) throw new Error(`Before-Pocket entry ${id} missing`);
        return { ...row, tags: [] };
      }),
    };
  });
}
