"use client";
// The Pocket's mode in front of the app (local-first design §8.3–§8.4;
// docs/design/screens/sync.md § The data-home screen). A browser is never
// the data home: with sync off it shows _Tes données sont sur un autre
// appareil_ in place of the app, never over figures, whether it holds a key
// or not. The mode is read from `GET me` when the gate mounts, when the tab
// comes back, and when a push comes back `sync_off` (the store's `off`).
// The screens below are mounted again when the mode changes, so the keys'
// lock asks again where this browser goes (pairing once sync is back on).
import type { MeResponse } from "@pocket/shared";
import {
  createContext,
  Fragment,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api } from "@/lib/api";
import { useOptionalStore } from "@/local";
import { DataHomeScreen } from "./data-home";
import { webModeScreen } from "./logic";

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
  const store = useOptionalStore();
  // A push the relay refused as `sync_off`: the mode changed elsewhere.
  const off = store?.sync?.state === "off";
  const [me, setMe] = useState<MeResponse | null>(null);

  const recheck = useCallback(async () => {
    const next = await api.me();
    setMe(next);
    return next;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: read again when a push comes back sync_off
  useEffect(() => {
    // Offline, or signed out (the API client's own redirect): the app as it is.
    recheck().catch(() => {});
  }, [recheck, off]);

  useEffect(() => {
    const again = () => {
      if (document.visibilityState === "visible") recheck().catch(() => {});
    };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [recheck]);

  const screen = me ? webModeScreen(me.pocket) : "normal";
  return (
    <SyncModeContext.Provider value={{ me, recheck }}>
      {screen === "dataHome" && me ? (
        <DataHomeScreen me={me} recheck={recheck} />
      ) : null}
      <div hidden={screen === "dataHome" || undefined} className="contents">
        <Fragment key={screen}>{children}</Fragment>
      </div>
    </SyncModeContext.Provider>
  );
}
