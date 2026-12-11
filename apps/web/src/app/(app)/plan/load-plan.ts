// Everything Plan and setup read, through the services (the only database
// code). Server only.
import "server-only";
import {
  addMonths,
  budgetMonthOf,
  type CarriedEntry,
  type Cents,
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
import {
  listCarriedInto,
  listMonths,
  loadMonthInput,
} from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { transactionsOnInstalmentLines } from "@/server/services/transactions";
import { serverToday } from "@/server/today";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";

export type PlanData = Awaited<ReturnType<typeof loadPlanData>>;

/**
 * The entries carried into the month, which its rollover rows add to their
 * planned amount (_150 € en décembre, dont 30 € reportés de novembre_), open
 * month or closed; and a closed month's live close, whose snapshot Plan reads
 * its planned amounts from (plan.md § States), null for an open month.
 */
async function loadPlanMonth(
  data: Pick<PlanData, "closedMonths" | "today">,
  month: MonthKey,
): Promise<{ close: MonthClose | null; carried: CarriedEntry[] }> {
  const db = getDb();
  const carried = await listCarriedInto(db, month);
  if (!data.closedMonths.includes(month)) return { close: null, carried };
  const input = await loadMonthInput(db, month, data.today);
  return { close: liveClose(input.closes, month) ?? null, carried };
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
  const monthInfos =
    storedRules.length > 0 ? (await listMonths(db, today)).months : [];
  const closedMonths: MonthKey[] = monthInfos
    .filter((m) => m.status === "closed")
    .map((m) => m.month);
  // _Modifié après clôture_ under the month strip, by closed month.
  const lateChanges: Partial<Record<MonthKey, Cents>> = {};
  for (const m of monthInfos) {
    if (m.status === "closed" && m.lateChange)
      lateChanges[m.month] = m.lateChange;
  }
  const first = storedRules[0]?.fromMonth;
  return {
    today,
    settings,
    closedMonths,
    lateChanges,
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

/** What /plan lists for `month` (plan.md § Data, § States). */
export async function loadPlanView(
  data: PlanData,
  month: MonthKey,
  opts: { showNotStarted: boolean },
) {
  const { close, carried } = await loadPlanMonth(data, month);
  const ctx = {
    ...planContext({
      rules: data.rules,
      groups: [...data.groups, ...data.archivedGroups],
      lines: [...data.lines, ...data.archivedLines],
      overrides: data.overrides,
    }),
    // Rollover rows carry what the last close sent on, open month or closed.
    carried,
  };
  return buildPlanView({
    month,
    current: data.current,
    ctx,
    showNotStarted: opts.showNotStarted,
    close,
  });
}
