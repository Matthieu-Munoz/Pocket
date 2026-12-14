// Home's _Reconnecte-toi pour synchroniser_ (home.md § Banners, priority 3:
// after the 12 words and a sync failure): the session expired with sync on;
// the app keeps working and only sending waits. ✕ hides it until the session
// changes. Shaped as shared's `HomeBanner` so Home's banner row draws it; the
// kind `sessionExpired` isn't in shared's union yet (the lane's report asks
// for it), so it rides as a `syncFailed` look with its own icon and words.
import type { HomeBanner } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { localDataPort, useSession } from "@/data/auth";
import { sessionBannerFor } from "./account-model";

export type ShownSessionBanner = {
  banner: HomeBanner;
  onAction: () => void;
  onClose: () => void;
};

export function useSessionBanner(): ShownSessionBanner | null {
  const state = useSession();
  const [dismissed, setDismissed] = useState(false);
  const [syncOn, setSyncOn] = useState(true);
  const expired = state.status === "expired";
  useEffect(() => {
    setDismissed(false);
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
  const shown = sessionBannerFor(state, { syncOn });
  if (!shown || dismissed) return null;
  return {
    banner: {
      kind: "syncFailed",
      icon: shown.icon as HomeBanner["icon"],
      headline: shown.headline,
      supporting: null,
      action: shown.action,
      actionLabel: shown.action,
    },
    onAction: () => router.push("/sign-in"),
    onClose: () => setDismissed(true),
  };
}
