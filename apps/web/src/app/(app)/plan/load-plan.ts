// Everything Plan and setup read, through the services (the only database
// code). Server only.
import "server-only";
import {
  addMonths,
  budgetMonthOf,
  type IsoDate,
  liveClose,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  monthOf,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listAccounts } from "@/server/services/accounts";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import { listMonths, loadMonthInput } from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { transactionsOnInstalmentLines } from "@/server/services/transactions";
import { serverToday } from "@/server/today";

export type PlanData = Awaited<ReturnType<typeof loadPlanData>>;

/**
 * A closed month's live close, whose snapshot Plan reads its planned
 * amounts from (plan.md § States); null for an open month.
 */
export async function loadPlanClose(
  data: Pick<PlanData, "closedMonths" | "today">,
  month: MonthKey,
): Promise<MonthClose | null> {
  if (!data.closedMonths.includes(month)) return null;
  const input = await loadMonthInput(getDb(), month, data.today);
  return liveClose(input.closes, month);
}

/**
 * The stored world for Plan and setup: settings and rules, groups and lines
 * (active and archived: archived lines still count in their archive month),
 * overrides, accounts and pots; today and the budget month it falls in.
 */
export async function loadPlanData() {
  // Request-time only: today and the stored world, never the build's.
  await io();
  const db = getDb();
  // Read once per request (phase plan, Decisions: start day).
  const today: IsoDate = serverToday();
  const [
    { settings, rules: storedRules },
    groups,
    archivedGroups,
    active,
    archived,
    accounts,
    pots,
    instalmentTransactions,
  ] = await Promise.all([
    getSettingsResponse(db),
    listGroups(db, {}),
    listGroups(db, { archived: true }),
    listLines(db, {}),
    listLines(db, { archived: true }),
    listAccounts(db, {}),
    listPots(db, {}),
    // Every live row on an instalment line, whatever its month (instalmentProgress).
    transactionsOnInstalmentLines(db),
  ]);
  // Before step 1 there is no rule yet: calendar months until one is chosen.
  const rules: MonthStartRule[] =
    storedRules.length > 0
      ? storedRules
      : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current: MonthKey = budgetMonthOf(today, rules);
  // Closed months, for the month heading's `task_alt` and the month list's
  // _Clôturé_ (bars spec § Month states). None before setup's first rule.
  const closedMonths: MonthKey[] =
    storedRules.length > 0
      ? (await listMonths(db, today)).months
          .filter((m) => m.status === "closed")
          .map((m) => m.month)
      : [];
  const first = storedRules[0]?.fromMonth;
  return {
    today,
    settings,
    closedMonths,
    rules,
    hasRules: storedRules.length > 0,
    current,
    /** Month switcher range: the first month to 12 months ahead. */
    min: first && first < current ? first : current,
    max: addMonths(current, 12),
    groups,
    archivedGroups,
    lines: active.lines,
    archivedLines: archived.lines,
    overrides: [...active.overrides, ...archived.overrides],
    accounts,
    pots,
    instalmentTransactions,
  };
}
