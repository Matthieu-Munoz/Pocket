"use client";

import { type RangeSyncState, rangeSyncText } from "@pocket/shared";
import { useEffect, useState } from "react";
import { useOptionalStoreSelect } from "@/local/react";
import { useOnline } from "@/ui/pocket/use-online";
import { rangeSyncOf, SENDING_AFTER_MS } from "./bars-logic";

/**
 * The range line's sync state from the tab's store and the browser's
 * connection (`rangeSyncOf`): one value each, so the heading renders again
 * only when the words change.
 */
export function useRangeSyncState(): RangeSyncState | null {
  const online = useOnline();
  const state = useOptionalStoreSelect((s) => s?.sync?.state ?? null);
  const unsent = useOptionalStoreSelect((s) => s?.sync?.unsent ?? 0);
  // _envoi…_ only for a sync that lasts: a save's quick push says nothing.
  const [sendingLong, setSendingLong] = useState(false);
  useEffect(() => {
    if (state !== "syncing") {
      setSendingLong(false);
      return;
    }
    const timer = setTimeout(() => setSendingLong(true), SENDING_AFTER_MS);
    return () => clearTimeout(timer);
  }, [state]);
  return rangeSyncOf(
    online,
    state === null ? null : { state, unsent },
    sendingLong,
  );
}

/** The sync segment's words (_hors ligne_, _envoi…_), null with nothing to say. */
export function useRangeSync(): string | null {
  const sync = useRangeSyncState();
  return sync ? rangeSyncText(sync) : null;
}
