import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivitySkeleton } from "@/ui/activity/activity-skeleton";
import { parseActivityQuery } from "@/ui/activity/query";
import { ActivityRoute } from "./activity-route";

export const metadata: Metadata = { title: "Activité" };

/**
 * Activité (activity.md): the budget month's operations by day, newest
 * first, with the search and filter chips; while searching, every month.
 * The transaction detail in the right pane from large (`?tx=<id>`), a page
 * below. The query string holds the month, the search and the filters; the
 * operations come from the browser's local store.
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
  return <ActivityRoute query={query} />;
}
