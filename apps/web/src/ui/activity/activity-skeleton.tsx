// Activity loading (activity.md § States), on the server while the page
// streams and in the browser until the local store opens.

/** Loading (activity.md § States): two day headers and five rows of static blocks. */
export function ActivitySkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-360">
      <h1 className="sr-only">Activité</h1>
      <div aria-hidden data-skeleton="" className="flex flex-col large:w-120">
        <div className="flex min-h-month-header items-center justify-between medium:my-6">
          <div className="h-7 w-32 rounded-small bg-surface-container-high" />
          <div className="h-10 w-24 rounded-small bg-surface-container-high" />
        </div>
        <div className="h-55 rounded-t-pocket rounded-b-[50%_18%] bg-surface-container-high" />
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
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
