// What Abonnements reads, through the services (the only database code).
// Server only.
import "server-only";
import {
  budgetMonthOf,
  type IsoDate,
  type MonthKey,
  type SubscriptionsResponse,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import { listRules } from "@/server/services/settings";
import { listSubscriptions } from "@/server/services/subscriptions";
import { serverToday } from "@/server/today";
import {
  type SubscriptionsView,
  subscriptionsView,
} from "@/ui/subscriptions/subscriptions-view";

export type SubscriptionsData = {
  view: SubscriptionsView;
  /** Each subscription's usual amount in cents, by line id. */
  amounts: Record<string, number>;
};

/**
 * The running subscriptions and their totals over the 12 months from today's
 * budget month (`listSubscriptions`), the month's overrides (_13,49 €
 * d’habitude, 15,99 € en décembre_) and the groups for the avatars. Before
 * setup's start day there is no budget month: the none state.
 */
export async function loadSubscriptions(): Promise<SubscriptionsData> {
  // Request-time only: today and the stored plan, never the build's.
  await io();
  const db = getDb();
  const today: IsoDate = serverToday();
  const rules = await listRules(db);
  if (rules.length === 0) return { view: { kind: "none" }, amounts: {} };
  const month: MonthKey = budgetMonthOf(today, rules);
  const [response, groups, archivedGroups, { overrides }] = await Promise.all([
    listSubscriptions(db, today),
    listGroups(db, {}),
    listGroups(db, { archived: true }),
    listLines(db, {}),
  ]);
  return {
    view: subscriptionsView(response, {
      month,
      current: month,
      groups: [...groups, ...archivedGroups],
      overrides: overrides.filter((o) => o.month === month),
    }),
    amounts: amountsOf(response),
  };
}

function amountsOf(response: SubscriptionsResponse): Record<string, number> {
  return Object.fromEntries(response.lines.map((l) => [l.id, l.amount]));
}
