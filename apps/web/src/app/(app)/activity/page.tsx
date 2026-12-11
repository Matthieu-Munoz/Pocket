import type { Metadata } from "next";
import { Suspense } from "react";
import { loadLineHeader } from "@/ui/activity/load-line-header";
import { parseActivityQuery } from "@/ui/activity/query";
import { PageMonthHeader } from "@/ui/bars/month-header";
import { ActivityScreen } from "./activity-screen";
import { loadActivity } from "./load-activity";

export const metadata: Metadata = { title: "Activité" };

/**
 * Activité (activity.md): the budget month's operations by day, newest
 * first, with the search and filter chips; while searching, every month.
 * The transaction detail in the right pane from large (`?tx=<id>`), a page
 * below. The query string holds the month, the search and the filters.
 */
export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return (
    <Suspense fallback={<ActivitySkeleton />}>
      <ActivityContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ActivityContent({
  searchParams,
}: {
  searchParams: PageProps<"/activity">["searchParams"];
}) {
  const query = parseActivityQuery(await searchParams);
  const data = await loadActivity(query);
  // Filtered by exactly one line: that line's progress over the month.
  const [onlyLine] = query.lines;
  const lineHeader =
    query.lines.length === 1 && onlyLine
      ? await loadLineHeader(onlyLine, query.month)
      : null;
  return <ActivityScreen query={query} data={data} lineHeader={lineHeader} />;
}

/** Loading (activity.md § States): two day headers and five rows of static blocks. */
function ActivitySkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-360">
      <PageMonthHeader title="Activité" />
      <div aria-hidden data-skeleton="" className="flex flex-col large:w-120">
        <div className="h-text-field rounded-full bg-surface-container-high" />
        {[2, 3].map((rows) => (
          <div key={rows} className="flex flex-col">
            <div className="mt-6 mb-1 flex h-day-header items-center px-4">
              <div className="h-4 w-32 rounded-small bg-surface-container-high" />
            </div>
            {Array.from({ length: rows }, (_, r) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: static blocks
                key={r}
                className="flex h-touch-target items-center gap-3 px-4"
              >
                <div className="size-avatar-dense shrink-0 rounded-full bg-surface-container-high" />
                <div className="h-4 w-3/5 rounded-small bg-surface-container-high" />
                <div className="ms-auto h-4 w-16 rounded-small bg-surface-container-high" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
