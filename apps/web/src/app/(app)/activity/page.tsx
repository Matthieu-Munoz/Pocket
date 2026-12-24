import { groups } from "@pocket/tokens";
import type { Metadata } from "next";
import { type CSSProperties, Suspense } from "react";
import { ActivitySkeleton } from "@/ui/activity/activity-skeleton";
import { ActivityRoute } from "./activity-route";

export const metadata: Metadata = { title: "Activité" };

// The blue pocket keeps the pastel palette in either theme. Only send the
// two roles used by its bar, leaving the full token table on the server.
const palette = Object.fromEntries(
  Object.entries(groups).flatMap(([color, { light }]) => [
    [`--segment-${color}`, light.fill],
    [`--on-segment-${color}`, light.onFill],
  ]),
) as CSSProperties;

/**
 * Activité (activity.md): the budget month's operations by day, newest
 * first, with a spending pocket and all-month search.
 * The transaction editor in the right pane from large (`#tx=<id>`), a page
 * below. One page whatever it opens on: the browser reads its address, whose
 * fragment holds the records and whose history entry holds the search; the
 * operations come from its local store.
 */
export default function ActivityPage() {
  return (
    <Suspense fallback={<ActivitySkeleton />}>
      <div className="contents" style={palette}>
        <ActivityRoute />
      </div>
    </Suspense>
  );
}
