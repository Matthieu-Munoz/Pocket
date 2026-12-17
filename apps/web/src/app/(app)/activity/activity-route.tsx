"use client";
// Activity on the browser's store (local-first plan, Task WT1): the
// skeleton until the store opens, then the list (or search) and, filtered by
// one line, its header, recomputed on every change of the records.
import { useSearchParams } from "@/lib/route";
import { StoreGated } from "@/local/gate";
import { useBundle, useToday } from "@/local/react";
import { useAutomaticEntries } from "@/local/run";
import {
  activityOnStore,
  lineHeaderOnStore,
} from "@/ui/activity/activity-local";
import { ActivitySkeleton } from "@/ui/activity/activity-skeleton";
import { type ActivityQuery, parseActivityQuery } from "@/ui/activity/query";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { RowFades } from "@/ui/system/row-fades";
import { ActivityScreen } from "./activity-screen";

export function ActivityRoute() {
  // Read even repeated filters from the browser, including on Back and Forward.
  const search = useSearchParams();
  const params: Record<string, string[]> = Object.create(null);
  search.forEach((value, key) => {
    params[key] ??= [];
    params[key].push(value);
  });
  const query = parseActivityQuery(params);
  return (
    <StoreGated fallback={<ActivitySkeleton />}>
      {() => <ActivityOnStore query={query} />}
    </StoreGated>
  );
}

function ActivityOnStore({ query }: { query: ActivityQuery }) {
  const today = useToday();
  useAutomaticEntries();
  // The query comes from the URL: its text names it across renders.
  const asked = JSON.stringify(query);
  const data = useBundle(
    (state) => activityOnStore(state, query, today),
    [asked, today],
  );
  // Filtered by exactly one line: that line's progress over the month.
  const [onlyLine] = query.lines;
  const lineHeader = useBundle(
    (state) =>
      query.lines.length === 1 && onlyLine
        ? lineHeaderOnStore(state, onlyLine, query.month, today)
        : null,
    [asked, today],
  );
  if (!data) return <ActivitySkeleton />;
  return (
    // Selecting an operation changes no figure of the list.
    <SettlingAmounts scope={JSON.stringify({ ...query, tx: null })}>
      <RowFades scope={asked} rows='[role="option"], h3'>
        <ActivityScreen query={query} data={data} lineHeader={lineHeader} />
      </RowFades>
    </SettlingAmounts>
  );
}
