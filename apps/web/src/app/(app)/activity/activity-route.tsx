"use client";
// Activity on the browser's store (local-first plan, Task WT1): the
// skeleton until the store opens, then the list (or search), recomputed on
// every change of the records.
import { StoreGated } from "@/local/gate";
import { useBundle, useToday } from "@/local/react";
import { useAutomaticEntries } from "@/local/run";
import { activityOnStore } from "@/ui/activity/activity-local";
import { ActivitySkeleton } from "@/ui/activity/activity-skeleton";
import { type ActivityQuery, activityHref, queryOf } from "@/ui/activity/query";
import { useAddress } from "@/ui/pocket/use-address";
import { useTidyAddress } from "@/ui/pocket/use-tidy-address";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { TitleKept } from "@/ui/system/use-object-title";
import { ActivityScreen } from "./activity-screen";

export function ActivityRoute() {
  // The month, the records and the search, on Back and Forward too.
  const address = useAddress("/activity");
  if (!address) return <ActivitySkeleton />;
  const query = queryOf(address);
  return (
    <>
      <TitleKept of="Activité" path="/activity" />
      <StoreGated fallback={<ActivitySkeleton />}>
        {() => <ActivityOnStore query={query} tx={address.params.get("tx")} />}
      </StoreGated>
    </>
  );
}

function ActivityOnStore({
  query,
  tx,
}: {
  query: ActivityQuery;
  /** The operation the address names, whether or not it can be one. */
  tx: string | null;
}) {
  const today = useToday();
  useAutomaticEntries();
  // The query comes from the address: its text names it across renders.
  const asked = JSON.stringify(query);
  const data = useBundle(
    (state) => activityOnStore(state, query, today),
    [asked, today],
  );
  // An id that isn't here opens nothing: it leaves the address.
  useTidyAddress(
    data && tx !== null && !data.selected
      ? { href: activityHref({ ...query, tx: null }), q: query.q }
      : null,
  );
  if (!data) return <ActivitySkeleton />;
  return (
    // Selecting an operation changes no figure of the list.
    <SettlingAmounts scope={JSON.stringify({ ...query, tx: null })}>
      <ActivityScreen query={query} data={data} />
    </SettlingAmounts>
  );
}
