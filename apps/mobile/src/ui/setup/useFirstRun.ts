// The first-run redirect (setup.md § Routes): once the local store first holds the
// settings, launch opens setup when it has not started (step 1 not saved).
// Once only per run, and only from the first screen: a launch through the
// Add shortcut (or any deep link) is left where it is.

import { type LocalState, settingsResponseOf } from "@pocket/shared";
import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { useStoreView } from "../plan/pocket-store";
import { launchTarget } from "./route";

/** Only the settings: the root layout rebuilds this on every change. */
const settingsOf = (state: LocalState) => settingsResponseOf(state).settings;

export function useFirstRun() {
  const settings = useStoreView(settingsOf);
  const pathname = usePathname();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !settings) return;
    done.current = true;
    if (pathname !== "/") return;
    const target = launchTarget(settings);
    if (target) router.push(target as `/setup/${string}`);
  }, [settings, pathname]);
}
