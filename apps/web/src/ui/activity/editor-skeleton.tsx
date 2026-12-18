// The transaction editor while its chunk loads (findings ledger WT16, RC12).

const BLOCK = "rounded-medium bg-surface-container-high";

/**
 * Still blocks where the editor's bar (back, the name, the menu) and its
 * amount land, in the editor's own heights, so nothing moves when it opens;
 * _Ouverture…_ for a screen reader.
 */
export function EditorSkeleton() {
  return (
    <div>
      <div aria-hidden data-skeleton="">
        <div className="flex min-h-14 items-center gap-3 large:min-h-12">
          <span className="size-10 shrink-0 rounded-full bg-surface-container-high large:hidden" />
          <span className={`h-6 w-40 max-w-full ${BLOCK}`} />
          <span className="ms-auto size-10 shrink-0 rounded-full bg-surface-container-high" />
        </div>
        <div className={`mt-2 h-16 w-48 max-w-full ${BLOCK}`} />
        <div className={`mt-6 h-4 w-56 max-w-full ${BLOCK}`} />
      </div>
      <p className="sr-only" role="status">
        Ouverture…
      </p>
    </div>
  );
}
