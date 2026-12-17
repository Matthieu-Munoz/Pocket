// Abonnements loading (subscriptions.md § States), on the server while the
// page streams and in the browser until the local store opens.
import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { pageWidth } from "../ahead/layout";

/** Loading (subscriptions.md § States): two blocks for the totals, three skeleton rows. */
export function SubscriptionsSkeleton() {
  return (
    <div className={pageWidth}>
      <TopAppBar title={SUBSCRIPTIONS_COPY.title} />
      <div aria-hidden data-skeleton="" className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <div className="h-10 w-full max-w-56 rounded-small bg-surface-container-high" />
          <div className="h-6 w-full max-w-40 rounded-small bg-surface-container-high" />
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
