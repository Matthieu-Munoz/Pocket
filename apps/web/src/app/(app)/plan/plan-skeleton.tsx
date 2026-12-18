import { MonthHeaderSkeleton } from "@/ui/bars/month-header-skeleton";
import { PocketSkeleton } from "@/ui/objects/pocket-skeleton";

/**
 * The real header (the month's name, _+ Ligne_ as a block), the pocket and
 * the groups as still blocks, in the screen's column and list-detail grid.
 * Never expose a placeholder balance.
 */
export function PlanSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-260">
      <MonthHeaderSkeleton actions={[{ wide: true }]} />
      <div
        aria-hidden
        data-skeleton=""
        className="large:grid large:grid-cols-[minmax(0,26.875rem)_minmax(0,1fr)] large:items-start large:gap-16"
      >
        <div>
          <PocketSkeleton
            blocks={["h-5 w-32", "mt-3 h-14 w-48", "mt-4 mb-4 h-11 w-full"]}
          />
          {[0, 1].map((n) => (
            <div key={n} className="mt-6 grid gap-0.5">
              <div className="mb-2 h-6 w-40 rounded-small bg-surface-container-high" />
              <div className="h-12 rounded-t-small bg-surface-container-high" />
              <div className="h-12 rounded-b-small bg-surface-container-high" />
            </div>
          ))}
        </div>
        <div className="hidden large:block">
          <div className="mb-6 h-7 w-48 rounded-small bg-surface-container-high" />
          <div className="h-28 rounded-small bg-surface-container-high" />
        </div>
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
