import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportsContent, ReportsSkeleton } from "@/ui/reports/reports-content";
import { REPORTS_COPY } from "@/ui/reports/reports-view";
import { TopAppBar } from "@/ui/system/top-app-bar";

export const metadata: Metadata = { title: REPORTS_COPY.title };

/** The reading page's width (1440px at large). */
const REPORTS_PAGE =
  "mx-auto w-full px-4 medium:px-6 expanded:px-8 large:max-w-360";

/**
 * Rapports (reports.md): report 1 (`?range=12` for 12 months, 6 by
 * default) above report 2 (`?month=YYYY-MM`, default the last ended month),
 * from the browser's store. Web only.
 */
export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <div className={REPORTS_PAGE}>
      <TopAppBar title={REPORTS_COPY.title} />
      <Suspense fallback={<ReportsSkeleton />}>
        <ReportsQuery searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

async function ReportsQuery({
  searchParams,
}: {
  searchParams: PageProps<"/reports">["searchParams"];
}) {
  const params = await searchParams;
  return <ReportsContent range={one(params.range)} month={one(params.month)} />;
}
