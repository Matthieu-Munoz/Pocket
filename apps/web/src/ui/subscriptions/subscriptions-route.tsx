"use client";
import { StoreGated } from "@/local/gate";
import { SubscriptionList } from "./subscriptions-screen";
import { SubscriptionsSkeleton } from "./subscriptions-skeleton";

export function SubscriptionsRoute() {
  return (
    <StoreGated fallback={<SubscriptionsSkeleton />}>
      {() => <SubscriptionList />}
    </StoreGated>
  );
}
