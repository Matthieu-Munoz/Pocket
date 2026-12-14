// Home loading (home.md § States), on the server while the page streams and
// in the browser until the local store opens.

/** Loading (home.md § States): the hero card's shape and rows as blocks. */
export function HomeSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:px-8">
      <div
        aria-hidden
        data-skeleton=""
        className="flex flex-col gap-8 pt-6 medium:pt-10"
      >
        <div className="h-10 w-56 rounded-small bg-surface-container-high" />
        <div className="h-56 rounded-large bg-surface-container-high" />
        <div className="flex flex-col gap-4">
          <div className="h-6 w-48 rounded-small bg-surface-container-high" />
          {[0, 1, 2].map((l) => (
            <div key={l} className="flex items-center gap-4">
              <div className="size-avatar rounded-full bg-surface-container-high" />
              <div className="h-4 flex-1 rounded-small bg-surface-container-high" />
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
