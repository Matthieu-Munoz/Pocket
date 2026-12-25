"use client";
// The Pocket's mode in front of the app (local-first design §8.3–§8.4;
// docs/design/screens/sync.md § The data-home screen). A browser is never
// the data home: with sync off it shows _Tes données sont sur un autre
// appareil_ in place of the app, never over figures, whether it holds a key
// or not. The mode is read from `GET me` when the gate mounts, when the tab
// comes back, and when a push comes back `sync_off` (the store's `off`).
// The screens below are mounted again when the mode changes, so the keys'
// lock asks again where this browser goes (pairing once sync is back on).
//
// Sync back on, a browser whose copy froze when it went off (`stoppedAt`)
// shows the stopped screen instead, while it still holds that copy: its
// old budget never resumes (the server refuses its pushes too). A new copy
// (deleted, then paired again) says so to the relay when its store opens
// (`POST devices/key {restart}`), which clears the server's mark, then pulls
// from the start; `GET me` is read again once it has.
//
// The mode read again when the page is shown is also what notices that the
// browser's session is now another account's (`watchIdentity`): the store
// then closes.
//
// A keep a turn-off from here left undone (`TurnedOffHere`, the tab closed
// or the leader changed hands between the server's yes and the keep) runs
// again here once the store is open (`pendingKeep`).
import type { MeResponse } from "@pocket/shared";
import {
  createContext,
  Fragment,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api";
import {
  firstPullDone,
  useOptionalStoreActions,
  useOptionalStoreSelect,
} from "@/local";
import { useLocalPocketId } from "@/local/react";
import { LateScreen } from "@/ui/system/late-screen";
import { beforeModeRead, browserScreen, recoverTurnOff } from "./turned-off";

// On every page, and most never show it: fetched once the page has loaded.
const loadDataHome = () => import("./data-home");

type SyncModeValue = {
  /** The last `GET me`, or null before it answered. */
  me: MeResponse | null;
  /** Reads the mode again; resolves with the answer. */
  recheck(): Promise<MeResponse>;
};

const SyncModeContext = createContext<SyncModeValue | null>(null);

/** The mode as the gate last read it, and a way to read it again (the switch's dialog). */
export function useSyncMode(): SyncModeValue | null {
  return useContext(SyncModeContext);
}

export function SyncModeGate({ children }: { children: ReactNode }) {
  // One value each: a sync's progress renders neither the gate nor the
  // screens reading its context (Y3).
  const actions = useOptionalStoreActions();
  const pocketId = useLocalPocketId();
  // A push the relay refused as `sync_off`: the mode changed elsewhere (or
  // this browser is stopped).
  const off = useOptionalStoreSelect((s) => s?.sync?.state === "off");
  const pulled = useOptionalStoreSelect(
    (s) => s?.phase === "ready" && firstPullDone(s.sync),
  );
  const pulledRef = useRef(pulled);
  pulledRef.current = pulled;
  // `GET me`, and whether this browser's store had pulled to the end when
  // it was read (`browserScreen`).
  const [read, setRead] = useState<{
    me: MeResponse;
    pulled: boolean;
    beforeRead: string | null;
  } | null>(null);
  const me = read?.me ?? null;

  const recheck = useCallback(async () => {
    let beforeRead: string | null = null;
    try {
      if (pocketId) beforeRead = await beforeModeRead(localStorage, pocketId);
    } catch {
      // The mode still matters when storage is denied.
    }
    const next = await api.me();
    setRead({ me: next, pulled: pulledRef.current, beforeRead });
    return next;
  }, [pocketId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: read again when a push comes back sync_off
  useEffect(() => {
    // Offline, or signed out (the API client's own redirect): the app as it is.
    recheck().catch(() => {});
  }, [recheck, off]);

  useEffect(() => {
    const again = () => {
      if (document.visibilityState === "visible") recheck().catch(() => {});
    };
    // Shown again from the browser's back/forward cache.
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) recheck().catch(() => {});
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("pageshow", restored);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("pageshow", restored);
    };
  }, [recheck]);

  // Stopped as `GET me` was read, but read before the store had pulled to
  // the end: read again once it has (an old copy stays stopped, a new one
  // was cleared as it started again).
  const selfStopped =
    me?.devices.find((d) => d.id === me.deviceId)?.stoppedAt != null;
  useEffect(() => {
    if (read && !read.pulled && pulled && selfStopped) {
      recheck().catch(() => {});
    }
  }, [read, pulled, selfStopped, recheck]);

  // A keep left undone by a turn-off from here: again, until it's done.
  const ready = useOptionalStoreSelect((s) => s?.phase === "ready");
  useEffect(() => {
    const keepOwnUnsent = actions?.keepOwnUnsent;
    if (!read || read.me.pocket.id !== pocketId || !ready || !keepOwnUnsent)
      return;
    const recover = async () =>
      recoverTurnOff(localStorage, read.me, read.beforeRead, keepOwnUnsent);
    recover().catch(() => {});
  }, [read, ready, actions, pocketId]);

  const screen = read
    ? browserScreen(read.me, { pulled: read.pulled })
    : "normal";
  const away = screen !== "normal";
  const mode = useMemo(() => ({ me, recheck }), [me, recheck]);
  return (
    <SyncModeContext.Provider value={mode}>
      {me ? (
        <LateScreen load={loadDataHome} open={away}>
          {({ DataHome }) => (
            <DataHome
              open={away}
              me={me}
              recheck={recheck}
              variant={screen === "stopped" ? "stopped" : "dataHome"}
            />
          )}
        </LateScreen>
      ) : null}
      <div hidden={away || undefined} className="contents">
        <Fragment key={screen}>{children}</Fragment>
      </div>
    </SyncModeContext.Provider>
  );
}
