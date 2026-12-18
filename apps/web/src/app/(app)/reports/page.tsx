import { REPORTS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { Suspense } from "react";
import { MONTH_COLUMN } from "@/ui/objects/page-column";
import { ReportsContent, ReportsSkeleton } from "@/ui/reports/reports-content";
import { cx } from "@/ui/system/cx";
import { TopAppBar } from "@/ui/system/top-app-bar";

export const metadata: Metadata = { title: REPORTS_COPY.title };

/** The locks' page (`.wide .page`): the month screens' column, 40px under it, 48 from expanded. */
const PAGE = cx(MONTH_COLUMN, "pb-10 expanded:pb-12 tabular");

/**
 * Rapports (reports.md, the Rapports lock): the closed months from the
 * browser's store; `?month=YYYY-MM` while a month is read. It opens from
 * Plan, so a phone's bar leads back there.
 */
export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <div className={PAGE}>
      <TopAppBar
        title={REPORTS_COPY.title}
        back={{ href: "/plan", label: REPORTS_COPY.back }}
      />
      <Suspense fallback={<ReportsSkeleton />}>
        <ReportsQuery searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReportsQuery({
  searchParams,
}: {
  searchParams: PageProps<"/reports">["searchParams"];
}) {
  const { month } = await searchParams;
  return <ReportsContent month={Array.isArray(month) ? month[0] : month} />;
}
