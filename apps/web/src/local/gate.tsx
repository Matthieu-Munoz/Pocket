"use client";
// What a screen on the store shows before it can read (plan, Task WT1): its
// own skeleton while the store opens or waits for its key (keys-ux takes the
// locked browser to /unlock), and the section error with _Réessayer_ when the
// store failed to open (09-content § Errors: _Impossible de charger cette
// partie._); _Réessayer_ asks the store to open again (`retry()`). The same
// error, its _Réessayer_ a new sync, when a browser's copy can't finish its
// first pull: its empty or half-pulled screens would say the budget is new
// and invite setup over the one the relay holds.
import type { ReactNode } from "react";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { useStoreActions, useStoreSelect } from "./react";
import { firstPullDone, type SyncStatus } from "./sync";
import type { TabPhase } from "./tabs";

export type StoreGate = "loading" | "failed" | "unreachable" | "ready";

/**
 * The skeleton while the store opens, and until this browser's copy has
 * pulled to the end once (`firstPullDone`): an empty or half-pulled copy
 * would flash a new budget, then jump. That first pull offline, failed or
 * refused: `unreachable` (nothing says the budget is empty). Sync off
 * (local only) reads the store as it is.
 */
export function storeGate(phase: TabPhase, sync: SyncStatus | null): StoreGate {
  if (phase === "failed") return "failed";
  if (phase !== "ready") return "loading";
  if (firstPullDone(sync)) return "ready";
  switch (sync?.state) {
    case "offline":
    case "failed":
    case "signedOut":
      return "unreachable";
    default:
      return "loading";
  }
}

export const STORE_FAILED = "Cette partie n’a pas pu s’afficher. Réessaie.";

export function StoreFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6">
      <EmptyState
        icon="sync_problem"
        title={STORE_FAILED}
        action={
          <Button variant="tonal" onClick={onRetry}>
            Réessayer
          </Button>
        }
      />
    </div>
  );
}

/**
 * The screen once the store is ready; `fallback` (the page's skeleton)
 * before; the error with _Réessayer_ if it failed to open (open again) or
 * an empty copy couldn't make its first pull (sync again).
 */
export function StoreGated({
  fallback,
  children,
}: {
  fallback: ReactNode;
  children: () => ReactNode;
}) {
  // The gate alone: a sync status change that leaves it renders nothing
  // again, so the screen under it doesn't either (sync-pass).
  const gate = useStoreSelect((s) => storeGate(s.phase, s.sync));
  const { retry, syncNow } = useStoreActions();
  if (gate === "failed") return <StoreFailed onRetry={retry} />;
  if (gate === "unreachable") return <StoreFailed onRetry={syncNow} />;
  if (gate === "loading") return fallback;
  return children();
}
