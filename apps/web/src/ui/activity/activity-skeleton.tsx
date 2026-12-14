// Activity loading (activity.md § States), on the server while the page
// streams and in the browser until the local store opens.
import { PageMonthHeader } from "@/ui/bars/month-header";

/** Loading (activity.md § States): two day headers and five rows of static blocks. */
export function ActivitySkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-360">
      <PageMonthHeader title="Activité" />
      <div aria-hidden data-skeleton="" className="flex flex-col large:w-120">
        <div className="h-text-field rounded-full bg-surface-container-high" />
        {[2, 3].map((rows) => (
          <div key={rows} className="flex flex-col">
            <div className="mt-6 mb-1 flex h-day-header items-center px-4">
              <div className="h-4 w-32 rounded-small bg-surface-container-high" />
            </div>
            {Array.from({ length: rows }, (_, r) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: static blocks
                key={r}
                className="flex h-touch-target items-center gap-3 px-4"
              >
                <div className="size-avatar-dense shrink-0 rounded-full bg-surface-container-high" />
                <div className="h-4 w-3/5 rounded-small bg-surface-container-high" />
                <div className="ms-auto h-4 w-16 rounded-small bg-surface-container-high" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
