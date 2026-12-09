// The first-run redirect (setup.md § Routes): once the cache first holds the
// settings, launch opens setup when it has not started (step 1 not saved).
// Once only per run, and only from the first screen: a launch through the
// Add shortcut (or any deep link) is left where it is.
import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { useLocalData } from "@/data/local";
import { launchTarget } from "./route";

export function useFirstRun() {
  const { data } = useLocalData();
  const pathname = usePathname();
  const done = useRef(false);
  const settings = data?.settings ?? null;
  useEffect(() => {
    if (done.current || !settings) return;
    done.current = true;
    if (pathname !== "/") return;
    const target = launchTarget(settings);
    if (target) router.push(target as `/setup/${string}`);
  }, [settings, pathname]);
}
