"use client";
import type { SyncSheetStatus } from "@pocket/shared";
import { useMemo, useRef } from "react";
import { useOptionalStoreSelect } from "@/local/react";
import { useOnline } from "./use-online";

/**
 * The status the sheet _Pas encore envoyées_ reads: `offline` when the
 * browser is. A sync under way keeps what the last one said, so that a retry,
 * asked for or not, takes nothing away before it has an answer.
 */
export function useSyncStatus(): SyncSheetStatus {
  const online = useOnline();
  const state = useOptionalStoreSelect((s) => s?.sync?.state ?? null);
  const unsent = useOptionalStoreSelect((s) => s?.sync?.unsent ?? 0);
  const quarantine = useOptionalStoreSelect((s) => s?.sync?.quarantine ?? 0);
  const now = useMemo<SyncSheetStatus>(() => {
    const off = state === "off" || state === "signedOut";
    return {
      state: !online && state !== null && !off ? "offline" : state,
      unsent,
      quarantine,
    };
  }, [online, state, unsent, quarantine]);
  const before = useRef(now);
  if (now.state !== "syncing") before.current = now;
  return before.current.state === "failed" ? before.current : now;
}
