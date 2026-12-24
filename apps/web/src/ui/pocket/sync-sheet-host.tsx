"use client";

import { syncSheetOpens } from "@pocket/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { whenIdle } from "@/ui/system/when-idle";
import { useSyncStatus } from "./sync-status";

const load = () => import("./sync-sheet").then((m) => m.SyncSheet);
type Sheet = Awaited<ReturnType<typeof load>>;

const Opener = createContext<(() => void) | null>(null);

/**
 * The sheet _Pas encore envoyées_, one for every place the sync status shows:
 * the sidebar, the rail, the range line, Réglages and Home's slip
 * (`useSyncSheet`). Fetched once the page is idle: no page waits for it, and
 * it is there offline, when it is asked for most.
 */
export function SyncSheetHost({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState<{ Sheet: Sheet } | null>(null);
  const [open, setOpen] = useState(false);
  const fetched = useCallback(
    () =>
      load().then(
        (Sheet) => setLoaded((had) => had ?? { Sheet }),
        // Asked for again by the next press.
        () => setOpen(false),
      ),
    [],
  );
  useEffect(() => whenIdle(() => void fetched()), [fetched]);
  const show = useCallback(() => {
    setOpen(true);
    void fetched();
  }, [fetched]);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Opener value={show}>
      {children}
      {loaded ? <loaded.Sheet open={open} onClose={close} /> : null}
    </Opener>
  );
}

/** Opens the sheet, whatever it has to say; null outside the app's shell. */
export function useOpenSyncSheet(): (() => void) | null {
  return useContext(Opener);
}

/** Opens the sheet; null while it would have nothing to say. */
export function useSyncSheet(): (() => void) | null {
  const show = useContext(Opener);
  const says = syncSheetOpens(useSyncStatus());
  return says ? show : null;
}
