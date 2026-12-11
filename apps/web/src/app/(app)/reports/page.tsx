import {
  addMonths,
  budgetMonthOf,
  liveClose,
  type MonthKey,
  monthKeySchema,
  planFor,
} from "@pocket/shared";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { getDb } from "@/server/db";
import { firstBudgetMonth, loadWithRules } from "@/server/services/months";
import { getGroupsReport, getMonthlyReport } from "@/server/services/reports";
import { getSettingsResponse } from "@/server/services/settings";
import { serverToday } from "@/server/today";
import { EmptyState } from "@/ui/pocket/empty-state";
import { RangeButtons } from "@/ui/reports/range-buttons";
import { GroupsReport, MonthlyReport } from "@/ui/reports/reports";
import {
  changedAfterClose,
  currentPlanned,
  groupsReport,
  monthlyReport,
  monthSwitch,
  REPORTS_COPY,
} from "@/ui/reports/reports-view";
import { TopAppBar } from "@/ui/system/top-app-bar";

export const metadata: Metadata = { title: REPORTS_COPY.title };

/**
 * Rapports (reports.md): report 1 (`?range=12` for 12 months, 6 by
 * default) above report 2 (`?month=YYYY-MM`, default the last ended month).
 * Web only.
 */
export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <div className="mx-auto w-full px-4 medium:px-6 expanded:px-8 large:max-w-360">
      <TopAppBar title={REPORTS_COPY.title} />
      <Suspense fallback={<ReportsSkeleton />}>
        <ReportsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

async function ReportsContent({
  searchParams,
}: {
  searchParams: PageProps<"/reports">["searchParams"];
}) {
  const params = await searchParams;
  await io();
  const db = getDb();
  const today = serverToday();
  const { rules } = await getSettingsResponse(db);
  if (rules.length === 0) {
    return <EmptyState icon="bar_chart" title={REPORTS_COPY.empty} />;
  }
  const current = budgetMonthOf(today, rules);
  const first = firstBudgetMonth(rules);
  const range: 6 | 12 = one(params.range) === "12" ? 12 : 6;
  const asked = monthKeySchema.safeParse(one(params.month));
  const month: MonthKey | undefined =
    asked.success && asked.data >= first && asked.data <= current
      ? asked.data
      : undefined;

  // One after the other: each logs the automatic entries due first.
  const monthly = await getMonthlyReport(
    db,
    { from: addMonths(current, 1 - range) },
    today,
  );
  const groups = await getGroupsReport(db, { month }, today);
  const input = await loadWithRules(db, rules, current, today);
  const view = monthlyReport(
    monthly.months,
    currentPlanned(planFor(current, input)),
    range,
  );
  // A closed month's bars changed after its close carry edit_calendar.
  // A closed month's late change is counted in its Hors plan (decision 3),
  // so that bar carries the mark whenever the month has one.
  const close = liveClose(input.closes, groups.month);
  const changedRows = close
    ? changedAfterClose(
        (await loadWithRules(db, rules, groups.month, today)).transactions,
        close,
        rules,
      )
    : null;
  const changed = changedRows && {
    ...changedRows,
    unplanned:
      changedRows.unplanned ||
      input.carried.some(
        (c) => c.reason === "lateChange" && c.fromMonth === groups.month,
      ),
  };
  const groupsView = groupsReport(groups, {
    groups: input.groups,
    lines: input.lines,
    changed,
  });

  return (
    <div className="flex flex-col gap-10">
      <MonthlyReport
        view={view}
        range={<RangeButtons range={range} month={month ?? null} />}
      />
      <GroupsReport
        view={groupsView}
        month={monthSwitch(groups.month, first, current, range)}
      />
    </div>
  );
}

/** Loading: the chart areas as blocks of their final height. */
function ReportsSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      <div
        aria-hidden
        className="h-60 rounded-medium bg-surface-container-high"
      />
      <div
        aria-hidden
        className="h-80 rounded-medium bg-surface-container-high"
      />
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
