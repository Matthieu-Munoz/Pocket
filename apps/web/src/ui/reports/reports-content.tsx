"use client";
// Rapports on the browser's store (local-first plan, Task WM1): both
// reports from `reportsPage` over the records, the skeleton until the store
// is open.
import { useMonthsBundle, useToday } from "@/ui/close/months-store";
import { EmptyState } from "@/ui/pocket/empty-state";
import { RangeButtons } from "./range-buttons";
import { useReportMotion } from "./report-motion";
import { GroupsReport, MonthlyReport } from "./reports";
import { REPORTS_COPY, reportsPage } from "./reports-view";

/** `?range=` and `?month=` as the URL gives them. */
export function ReportsContent({
  range,
  month,
}: {
  range?: string;
  month?: string;
}) {
  const today = useToday();
  const read = useMonthsBundle(
    (s) => ({ page: reportsPage(s, { today, range, month }) }),
    [today, range, month],
  );
  const plots = useReportMotion(read?.page ?? null);
  if (!read) return <ReportsSkeleton />;
  const { page } = read;
  if (!page) return <EmptyState icon="bar_chart" title={REPORTS_COPY.empty} />;
  return (
    <div ref={plots} className="flex flex-col gap-10">
      <MonthlyReport
        view={page.view}
        range={<RangeButtons range={page.range} month={page.month} />}
      />
      <GroupsReport
        view={page.groupsView}
        month={page.switcher}
        partial={page.partial}
      />
    </div>
  );
}

/** Loading: the chart areas as blocks of their final height. */
export function ReportsSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      <div
        aria-hidden
        data-skeleton=""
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
