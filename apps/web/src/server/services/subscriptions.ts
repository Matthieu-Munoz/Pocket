// GET subscriptions (roadmap §2.4; phase 3 plan, Task A4; subscriptions.md §
// Data): the bill lines with _Abonnement_ on that are still running (not
// archived, not ended before today's budget month), in plan order (the
// clients sort by monthly equivalent), and the engine's totals over the 12
// months from today's. 409 `setupNotStarted` before setup's start day, like
// the other month routes.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  budgetMonthOf,
  type IsoDate,
  type SubscriptionsResponse,
  subscriptionTotals,
} from "@pocket/shared";
import type { DbOrTx } from "@/server/api";
import { loadWithRules } from "./months";
import { requireRules } from "./settings";

const { groups, lines } = schema;

export async function listSubscriptions(
  db: DbOrTx,
  today: IsoDate,
): Promise<SubscriptionsResponse> {
  const rules = await requireRules(db);
  const month = budgetMonthOf(today, rules);
  const rows = await db
    .select({ line: lines })
    .from(lines)
    .innerJoin(groups, sql`${groups.id} = ${lines.groupId}`)
    .where(
      sql`${lines.kind} = 'bill' and ${lines.subscription} and ${lines.archivedAt} is null and (${lines.endMonth} is null or ${lines.endMonth} >= ${month})`,
    )
    .orderBy(groups.sortOrder, lines.sortOrder, lines.createdAt, lines.id);
  const subscriptions = rows.map((r) => r.line);
  const ctx = await loadWithRules(db, rules, month, today);
  return {
    lines: subscriptions,
    ...subscriptionTotals(subscriptions, month, ctx),
  };
}
