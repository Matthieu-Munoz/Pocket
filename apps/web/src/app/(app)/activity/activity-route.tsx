"use client";
// Activity on the browser's store (local-first plan, Task WT1): the
// skeleton until the store opens, then the list (or search), recomputed on
// every change of the records.
import { StoreGated } from "@/local/gate";
import { useBundle, useToday } from "@/local/react";
import { useAutomaticEntries } from "@/local/run";
import { activityOnStore } from "@/ui/activity/activity-local";
import { ActivitySkeleton } from "@/ui/activity/activity-skeleton";
import { type ActivityQuery, queryOf } from "@/ui/activity/query";
import { useAddress } from "@/ui/pocket/use-address";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { ActivityScreen } from "./activity-screen";

export function ActivityRoute() {
  // The month, the records and the search, on Back and Forward too.
  const address = useAddress("/activity");
  if (!address) return <ActivitySkeleton />;
  const query = queryOf(address);
  return (
    <StoreGated fallback={<ActivitySkeleton />}>
      {() => <ActivityOnStore query={query} />}
    </StoreGated>
  );
}

function ActivityOnStore({ query }: { query: ActivityQuery }) {
  const today = useToday();
  useAutomaticEntries();
  // The query comes from the address: its text names it across renders.
  const asked = JSON.stringify(query);
  const data = useBundle(
    (state) => activityOnStore(state, query, today),
    [asked, today],
  );
  if (!data) return <ActivitySkeleton />;
  return (
    // Selecting an operation changes no figure of the list.
    <SettlingAmounts scope={JSON.stringify({ ...query, tx: null })}>
      <ActivityScreen query={query} data={data} />
    </SettlingAmounts>
  );
}
