import { ApiError, FAILURE_COPY } from "@pocket/shared";
import { Button, buttonClasses } from "@/ui/system/button";
import { EmptyState } from "./empty-state";

/**
 * Whether a failure is a request that reached no server (09-content
 * § Errors, RC21): the API client's `status` 0, a fetch the network
 * refused, or a browser that knows it is offline. Anything else (a render,
 * the browser's store, a server that answered) is not the server's silence.
 */
export function reachedNoServer(failure: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return true;
  if (failure instanceof ApiError) return failure.status === 0;
  return (
    failure instanceof TypeError &&
    /failed to fetch|networkerror|load failed/i.test(failure.message)
  );
}

/**
 * The page that couldn't show itself, the one every error boundary and the
 * static 500 page draw (09-content § Errors, RC21). The sentence is
 * `FAILURE_COPY.sentence` unless no server answered (`server`: _Le serveur
 * ne répond pas…_, with `cloud_off`). _Réessayer_ is the boundary's `retry`;
 * without one (the static 500 page) a plain link to the page asked for,
 * which works with no script (ledger C-1). `landmark`: the page's `<main>`,
 * off inside a layout that has one (the app's shell, setup).
 */
export function ServerErrorPage({
  server = true,
  onRetry,
  landmark = true,
}: {
  server?: boolean;
  onRetry?: () => void;
  landmark?: boolean;
}) {
  const state = (
    <EmptyState
      icon={server ? "cloud_off" : undefined}
      title={server ? FAILURE_COPY.server : FAILURE_COPY.sentence}
      action={
        onRetry ? (
          <Button variant="tonal" onClick={() => onRetry()}>
            {FAILURE_COPY.retry}
          </Button>
        ) : (
          // biome-ignore lint/a11y/useValidAnchor: an empty href is this page's own URL, its query with it; the static page knows no other way to name it
          <a href="" className={buttonClasses({ variant: "tonal" })}>
            {FAILURE_COPY.retry}
          </a>
        )
      }
    />
  );
  return landmark ? (
    <main className="min-h-dvh bg-surface px-4">{state}</main>
  ) : (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6">
      {state}
    </div>
  );
}
