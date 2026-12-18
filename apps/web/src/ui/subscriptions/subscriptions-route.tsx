"use client";
import { lazy, Suspense, useEffect } from "react";
import { StoreGated } from "@/local/gate";
import { SubscriptionsSkeleton } from "./subscriptions-skeleton";

// The screen reads the browser's local store, so it never paints before the
// gate opens: its code (the screen, the forecast pocket, the renewals
// engine) is fetched while the store opens, not with the page's first load
// (e2e/first-load.spec.ts). Until both are there, the skeleton shows.
const loadScreen = () => import("./subscriptions-screen");
const SubscriptionList = lazy(() =>
  loadScreen().then((m) => ({ default: m.SubscriptionList })),
);

export function SubscriptionsRoute() {
  useEffect(() => {
    void loadScreen();
  }, []);
  return (
    <StoreGated fallback={<SubscriptionsSkeleton />}>
      {() => (
        <Suspense fallback={<SubscriptionsSkeleton />}>
          <SubscriptionList />
        </Suspense>
      )}
    </StoreGated>
  );
}
