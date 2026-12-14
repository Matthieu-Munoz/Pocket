// The sync mode as the server says it (local-only, LO1–LO2): read at
// launch, when the app comes back to the foreground and when the relay
// refuses a push (`sync_off`). The data home keeps `local`; sync back on
// lets the outbox go; another phone that is no longer the home, or whose
// home is elsewhere, gives way to /sync/elsewhere; a phone left there
// leaves it once the mode lets it. A store not open yet is
// the first run's: it sends a Pocket whose home is elsewhere there itself.
import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useLocalPhase, useRelaySync } from "@/data/local-store";
import { watchSkips, watchTarget } from "./mode";
import { followMode } from "./services";

export function useSyncModeWatch(signedIn: boolean): void {
  const { phase } = useLocalPhase();
  const refused = useRelaySync().state === "syncOff";
  const pathname = usePathname();
  const [foreground, setForeground] = useState(0);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setForeground((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: read again at each launch, foreground and refusal
  useEffect(() => {
    if (!signedIn || phase !== "ready") return;
    if (watchSkips(pathname)) return;
    let live = true;
    followMode().then(
      (route) => {
        const to = watchTarget(pathname, route);
        if (live && to) router.replace(to as never);
      },
      // Offline or the server down: the mode stays as it was kept.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [signedIn, phase, refused, foreground]);
}
