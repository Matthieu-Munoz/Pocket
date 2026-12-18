"use client";

import { reachedNoServer, ServerErrorPage } from "@/ui/pocket/server-error";

/**
 * A screen that failed to show itself (09-content § Errors, RC21): the
 * neutral sentence, or the server's when no server answered. _Réessayer_
 * fetches the page again: `retry`, not `reset`, which only renders the
 * failed Server Component payload again (error.md § retry). Inside the
 * shell's own `<main>`.
 */
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ServerErrorPage
      server={reachedNoServer(error)}
      onRetry={retry}
      landmark={false}
    />
  );
}
