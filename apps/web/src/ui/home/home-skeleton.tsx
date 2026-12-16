// Home loading and failed (home.md § States), on the server while the page
// streams and in the browser until the local store opens.
import { HOME_COPY } from "@pocket/shared";
import { Pocket } from "@/ui/objects";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";

const COLUMN = "mx-auto w-full max-w-143 px-4 expanded:max-w-264 expanded:px-8";
// As wide as the first column, where the page lands.
const FIRST = "expanded:w-[calc((100%-2.75rem)*1.3/2.3)]";

/** Loading: the pocket with blocks for the figure and the pace, then five bar tracks. Still. */
export function HomeSkeleton() {
  return (
    <div className={COLUMN}>
      <div aria-hidden data-skeleton="" className={FIRST}>
        <div className="flex min-h-month-header items-center medium:pt-10 medium:pb-6">
          <div className="h-8 w-40 rounded-small bg-surface-container-high" />
        </div>
        <Pocket
          pages={[
            {
              id: "rest",
              name: "",
              content: (
                <div className="px-pocket-inset pt-4 *:rounded-small *:bg-on-brand/12">
                  <div className="h-4 w-32" />
                  <div className="mt-5 h-16 w-56 max-w-full" />
                  <div className="mt-6 mb-2 h-10 w-44 max-w-full" />
                </div>
              ),
            },
          ]}
        />
        <div className="mt-5.5 flex flex-col gap-(--spacing-spending-bar-gap) pt-10.5 expanded:mt-6">
          {[0, 1, 2, 3, 4].map((line) => (
            <div
              key={line}
              className="h-spending-bar rounded-small bg-surface-container-high"
            />
          ))}
        </div>
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}

/** No data and no server to get it from. */
export function HomeFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={COLUMN}>
      <h1 className="sr-only">Accueil</h1>
      <EmptyState
        icon="cloud_off"
        title={HOME_COPY.serverDown}
        action={
          <Button variant="tonal" onClick={onRetry}>
            {HOME_COPY.retry}
          </Button>
        }
      />
    </div>
  );
}
