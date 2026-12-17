"use client";
// Abonnements on the browser's store (local-first plan, Task WT1): the
// skeleton until the store opens, then `subscriptionsBundle` for today.
import { subscriptionsBundle } from "@pocket/shared";
import { StoreGated } from "@/local/gate";
import { useBundle, useToday } from "@/local/react";
import { subscriptionsViewFrom } from "./subscriptions-local";
import { SubscriptionsScreen } from "./subscriptions-screen";
import { SubscriptionsSkeleton } from "./subscriptions-skeleton";

export function SubscriptionsRoute() {
  return (
    <StoreGated fallback={<SubscriptionsSkeleton />}>
      {() => <SubscriptionsOnStore />}
    </StoreGated>
  );
}

function SubscriptionsOnStore() {
  const today = useToday();
  const view = useBundle(
    (state) =>
      subscriptionsViewFrom(subscriptionsBundle(state, { today }), today),
    [today],
  );
  if (!view) return <SubscriptionsSkeleton />;
  return <SubscriptionsScreen view={view} />;
}
