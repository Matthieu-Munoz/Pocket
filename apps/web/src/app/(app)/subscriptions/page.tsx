import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
  READING_PAGE,
  SubscriptionsScreen,
} from "@/ui/subscriptions/subscriptions-screen";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { loadSubscriptions } from "./load-subscriptions";

export const metadata: Metadata = { title: SUBSCRIPTIONS_COPY.title };

/**
 * Abonnements (subscriptions.md): what the subscriptions cost per month and
 * per year, then each one, largest monthly equivalent first; a row opens
 * the line in Plan (`/plan?line=<id>`).
 */
export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<SubscriptionsSkeleton />}>
      <SubscriptionsContent />
    </Suspense>
  );
}

async function SubscriptionsContent() {
  const { view, amounts } = await loadSubscriptions();
  return <SubscriptionsScreen view={view} amounts={amounts} />;
}

/** Loading (subscriptions.md § States): two blocks for the totals, three skeleton rows. */
function SubscriptionsSkeleton() {
  return (
    <div className={READING_PAGE}>
      <TopAppBar title={SUBSCRIPTIONS_COPY.title} />
      <div aria-hidden data-skeleton="" className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <div className="h-10 w-56 rounded-small bg-surface-container-high" />
          <div className="h-6 w-40 rounded-small bg-surface-container-high" />
        </div>
        <div className="flex flex-col">
          {[0, 1, 2].map((r) => (
            <div key={r} className="flex h-14 items-center gap-3">
              <div className="size-avatar-dense shrink-0 rounded-full bg-surface-container-high" />
              <div className="h-4 w-3/5 rounded-small bg-surface-container-high" />
              <div className="ms-auto h-4 w-16 rounded-small bg-surface-container-high" />
            </div>
          ))}
        </div>
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
