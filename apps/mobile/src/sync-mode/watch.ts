// The sync mode as the server says it (local-only, LO1–LO2): read at
// launch, when the app comes back to the foreground and when the relay
// refuses a push (`sync_off`). The data home keeps `local`; sync back on
// lets the outbox go; another phone that is no longer the home, or whose
// home is elsewhere, gives way to /sync/elsewhere. A store not open yet is
// the first run's: it sends a Pocket whose home is elsewhere there itself.
import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useLocalPhase, useRelaySync } from "@/data/local-store";
import { followMode } from "./services";

/** The screens that run the mode's own work: nothing redirects away from them. */
const OWN_ROUTES = ["/sync/", "/phrase", "/restore", "/sign-in"];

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
    if (OWN_ROUTES.some((r) => pathname.startsWith(r))) return;
    let live = true;
    followMode().then(
      (route) => {
        if (live && route && pathname !== route) router.replace(route as never);
      },
      // Offline or the server down: the mode stays as it was kept.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [signedIn, phase, refused, foreground]);
}
