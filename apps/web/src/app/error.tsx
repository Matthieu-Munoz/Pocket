"use client";

import { EmptyState } from "@/ui/pocket/empty-state";
import { reachedNoServer, ServerErrorPage } from "@/ui/pocket/server-error";
import { Button } from "@/ui/system/button";

/**
 * A public page (Connexion, Confidentialité, the pairing and unlock pages)
 * that failed to show itself: the same page as the app's (RC21, WX16),
 * Pocket's instead of Next's English one. The page's `<main>`.
 */
export default function RootError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <ServerErrorPage server={reachedNoServer(error)} onRetry={retry} />;
}

// The public failure screens share one client entry point so every route
// does not ship a second copy of the pocket and action for the 404.
export function MissingPage() {
  return (
    <EmptyState
      icon="search_off"
      title="Cette page n’existe pas."
      action={
        <Button variant="tonal" href="/plan">
          Aller au plan
        </Button>
      }
    />
  );
}
