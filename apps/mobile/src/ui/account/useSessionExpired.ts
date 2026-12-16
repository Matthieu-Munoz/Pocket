// Whether the session expired with sync on (home.md § What waits): the app
// keeps working and only sending waits, so Home's slip says _Reconnecte-toi_.
import { useEffect, useState } from "react";
import { localDataPort, useSession } from "@/data/auth";
import { sessionBannerFor } from "./account-model";

export function useSessionExpired(): boolean {
  const state = useSession();
  const [syncOn, setSyncOn] = useState(true);
  const expired = state.status === "expired";
  useEffect(() => {
    if (!expired) return;
    let live = true;
    localDataPort()
      .mode()
      .then((m) => live && setSyncOn(m.syncMode === "cloud"))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [expired]);
  return sessionBannerFor(state, { syncOn }) !== null;
}
