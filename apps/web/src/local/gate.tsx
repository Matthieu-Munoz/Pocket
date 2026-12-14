"use client";
// What a screen on the store shows before it can read (plan, Task WT1): its
// own skeleton while the store opens or waits for its key (keys-ux takes the
// locked browser to /unlock), and the section error with _Réessayer_ when the
// store failed to open (09-content § Errors: _Impossible de charger cette
// partie._); _Réessayer_ asks the store to open again (`retry()`).
import type { ReactNode } from "react";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { useStore } from "./react";
import type { TabPhase } from "./tabs";

export type StoreGate = "loading" | "failed" | "ready";

export function storeGate(phase: TabPhase): StoreGate {
  if (phase === "ready") return "ready";
  return phase === "failed" ? "failed" : "loading";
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
 * before; the error with _Réessayer_ if it failed to open.
 */
export function StoreGated({
  fallback,
  children,
}: {
  fallback: ReactNode;
  children: () => ReactNode;
}) {
  const store = useStore();
  const gate = storeGate(store.phase);
  if (gate === "failed") return <StoreFailed onRetry={store.retry} />;
  if (gate === "loading") return fallback;
  return children();
}
