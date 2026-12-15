// The store as it is when a screen acts (Phase 7, ledger Y3): a flow that
// reads the store in the middle of its work (the close's catch-up, a key
// rotation, a device's removal, the turn-off) needs the latest snapshot,
// not the one of its last render, but must not render again on every
// status change (_envoi…_, a pull's progress) to keep it.
import { useCallback, useRef } from "react";
import {
  type LocalStoreHandle,
  type TabSnapshot,
  useOptionalStoreActions,
  useOptionalStoreSelect,
  useStoreActions,
  useStoreSelect,
} from "@/local";

/**
 * A getter for the store now: its latest snapshot and its actions. The
 * snapshot is kept as the store announces it (React asks the selector at
 * every change to compare), the selector's answer never changes, so the
 * component isn't rendered again by it. Throws outside a provider.
 */
export function useLatestStore(): () => LocalStoreHandle {
  const actions = useStoreActions();
  const latest = useRef<TabSnapshot | null>(null);
  useStoreSelect((snapshot) => {
    latest.current = snapshot;
    return null;
  });
  return useCallback(
    () => ({ ...(latest.current as TabSnapshot), ...actions }),
    [actions],
  );
}

/** `useLatestStore` outside a provider too: the getter answers null there. */
export function useOptionalLatestStore(): () => LocalStoreHandle | null {
  const actions = useOptionalStoreActions();
  const latest = useRef<TabSnapshot | null>(null);
  useOptionalStoreSelect((snapshot) => {
    latest.current = snapshot;
    return null;
  });
  return useCallback(
    () =>
      actions && latest.current ? { ...latest.current, ...actions } : null,
    [actions],
  );
}
