"use client";
// What a screen on the store shows before it can read (plan, Task WT1): its
// own skeleton while the store opens or waits for its key (keys-ux takes the
// locked browser to /unlock), and the section error with _Réessayer_ when the
// store failed to open (09-content § Errors: _Impossible de charger cette
// partie._); _Réessayer_ asks the store to open again (`retry()`). The same
// error, its _Réessayer_ a new sync, when a browser that holds nothing yet
// can't make its first pull: its empty screens would say the budget is new
// and invite setup over the one the relay holds.
import type { ReactNode } from "react";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { useStore } from "./react";
import type { SyncStatus } from "./sync";
import type { TabPhase } from "./tabs";

export type StoreGate = "loading" | "failed" | "unreachable" | "ready";

/** Whether this browser's copy holds anything yet, and how its sync goes. */
export type FirstPull = Pick<SyncStatus, "state" | "lastSyncedAt"> & {
  empty: boolean;
};

/**
 * The skeleton while the store opens, and while a browser that holds
 * nothing yet makes its first pull (an empty screen would flash, then jump).
 * That first pull offline, failed or refused: `unreachable` (nothing says
 * the budget is empty). Sync off (local only) reads the store as it is.
 */
export function storeGate(phase: TabPhase, pull?: FirstPull | null): StoreGate {
  if (phase === "failed") return "failed";
  if (phase !== "ready") return "loading";
  if (pull?.empty !== true || pull.lastSyncedAt !== null) return "ready";
  switch (pull.state) {
    case "idle":
    case "syncing":
      return "loading";
    case "offline":
    case "failed":
    case "signedOut":
      return "unreachable";
    case "off":
      return "ready";
  }
}

export const STORE_FAILED = "Impossible de charger cette partie.";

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
  const store = useStore();
  const gate = storeGate(
    store.phase,
    store.sync && {
      state: store.sync.state,
      lastSyncedAt: store.sync.lastSyncedAt,
      empty: store.state === null || store.state.all("settings").length === 0,
    },
  );
  if (gate === "failed") return <StoreFailed onRetry={store.retry} />;
  if (gate === "unreachable") return <StoreFailed onRetry={store.syncNow} />;
  if (gate === "loading") return fallback;
  return children();
}
