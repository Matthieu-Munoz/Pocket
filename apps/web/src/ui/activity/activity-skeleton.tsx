// Activity loading (activity.md § States), on the server while the page
// streams and in the browser until the local store opens.
import { MonthHeaderSkeleton } from "@/ui/bars/month-header-skeleton";
import { PocketSkeleton } from "@/ui/objects/pocket-skeleton";

/**
 * Loading (activity.md § States): the real header with the month's name,
 * the pocket, then two day headers and five rows of still blocks, in the
 * screen's own column and grid (activity-screen.tsx), so nothing moves when
 * the data arrives.
 */
export function ActivitySkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-[74rem]">
      <MonthHeaderSkeleton actions={[{ className: "large:hidden" }]} />
      <div
        aria-hidden
        data-skeleton=""
        className="large:grid large:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] large:items-start large:gap-x-16"
      >
        <div className="flex flex-col">
          <PocketSkeleton
            blocks={["h-5 w-32", "mt-3 h-14 w-48", "mt-3 mb-4 h-5 w-40"]}
          />
          {[2, 3].map((rows) => (
            <div key={rows} className="flex flex-col">
              <div className="mt-6 mb-1 flex h-day-header items-center">
                <div className="h-4 w-32 rounded-small bg-surface-container-high" />
              </div>
              {Array.from({ length: rows }, (_, r) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: static blocks
                  key={r}
                  className="flex h-13.5 items-center gap-3"
                >
                  <div className="h-10 w-11 shrink-0 rounded-small bg-surface-container-high" />
                  <div className="h-4 w-3/5 rounded-small bg-surface-container-high" />
                  <div className="ms-auto h-4 w-16 rounded-small bg-surface-container-high" />
                </div>
              ))}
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
