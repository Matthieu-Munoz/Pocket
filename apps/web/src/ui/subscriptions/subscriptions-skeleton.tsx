// Abonnements loading (subscriptions.md § States), on the server while the
// page streams and in the browser until the local store opens.
import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import { ForecastHeader } from "@/ui/ahead/forecast-header";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { PocketSkeleton } from "@/ui/objects/pocket-skeleton";
import { cx } from "@/ui/system/cx";

/**
 * The screen's own frame (RC12): its header with the way back to Plan, the
 * real pocket as still blocks, and three rows, in the screen's column and
 * list-detail grid, so nothing moves when the list arrives. No placeholder
 * amount.
 */
export function SubscriptionsSkeleton() {
  return (
    <div className={MONTH_COLUMN}>
      <ForecastHeader
        title={SUBSCRIPTIONS_COPY.title}
        action={SUBSCRIPTIONS_COPY.newShort}
      />
      <div
        aria-hidden
        data-skeleton=""
        className={cx(LIST_DETAIL, "flex flex-col gap-y-7")}
      >
        <PocketSkeleton
          blocks={["h-5 w-32", "mt-3 h-14 w-48", "mt-4 mb-4 h-34 w-full"]}
        />
        <div className="min-w-0">
          <div className="mb-2 h-6 w-40 rounded-small bg-surface-container-high" />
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
