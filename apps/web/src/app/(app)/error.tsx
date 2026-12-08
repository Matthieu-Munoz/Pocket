"use client";

import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";

/**
 * A page that failed to load (R6, 09-content § Errors): the server didn't
 * answer; _Réessayer_ fetches the page again: `retry`, not `reset`, which
 * only renders the failed Server Component payload again (error.md § retry).
 */
export default function ErrorPage({
  retry,
}: {
  error: Error;
  retry: () => void;
}) {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6">
      <EmptyState
        icon="cloud_off"
        title="Le serveur ne répond pas. Réessaie dans un moment."
        action={
          <Button variant="tonal" onClick={() => retry()}>
            Réessayer
          </Button>
        }
      />
    </div>
  );
}
