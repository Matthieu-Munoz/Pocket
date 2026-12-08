"use client";

import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";

/**
 * A page that failed to load (R6, 09-content § Errors): the server didn't
 * answer; _Réessayer_ renders the page again.
 */
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6">
      <EmptyState
        icon="cloud_off"
        title="Le serveur ne répond pas. Réessaie dans un moment."
        action={
          <Button variant="tonal" onClick={reset}>
            Réessayer
          </Button>
        }
      />
    </div>
  );
}
