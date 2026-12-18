"use client";

import { reachedNoServer, ServerErrorPage } from "@/ui/pocket/server-error";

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
