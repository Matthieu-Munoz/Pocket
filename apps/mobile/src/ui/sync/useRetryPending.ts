// The one _Réessayer_ for unsent ops, bound to the store: the sync sheet's
// and step 2's of a close (wave 5d). `retrying` is the button's loading
// state; a tap while it runs does nothing.
import { useState } from "react";
import { retryFailed, retryStorage } from "@/data/mutations";
import { retrySync } from "@/data/sync";
import { type PendingRetry, retryPending, retryRunner } from "./sync-status";

export function useRetryPending(): {
  retrying: boolean;
  retry: (action: PendingRetry) => void;
} {
  const [retrying, setRetrying] = useState(false);
  const [retry] = useState(() =>
    retryRunner(
      (action) =>
        retryPending(action, { retryStorage, retryFailed, retrySync }),
      setRetrying,
    ),
  );
  return { retrying, retry };
}
