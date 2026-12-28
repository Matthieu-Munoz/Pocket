// What a launch opens (onboarding design § Who sees what): the tour, then
// setup, while setup's first step isn't saved. Decided once per run, on
// Accueil, when this phone holds the whole Pocket: a phone just added to one
// finds its setup in the first pull. The keys' screens come before (where the
// budget lives, the 12 words); a launch through the Add shortcut, or any deep
// link, is left where it is.
import { type LocalState, settingsResponseOf } from "@pocket/shared";
import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { useRelaySync } from "@/data/local-store";
import { readDiscovery } from "../discover/device-record";
import { useStoreView } from "../plan/pocket-store";
import { launchTarget } from "./route";

/** Only the settings: the root layout rebuilds this on every change. */
const settingsOf = (state: LocalState) => settingsResponseOf(state).settings;

/** The screens a phone goes through before it has its Pocket, whole. */
const BEFORE =
  /^\/(first-run|phrase|pair|sign-in|restore|migration|revoked|sync)(\/|$)/;

export function useFirstRun() {
  const settings = useStoreView(settingsOf);
  const { state, pulled } = useRelaySync();
  const pathname = usePathname();
  const whole = pulled === true || state === "local";
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !settings || BEFORE.test(pathname)) return;
    if (pathname !== "/") {
      done.current = true;
      return;
    }
    if (!whole) return;
    done.current = true;
    const target = launchTarget(settings, readDiscovery());
    if (target) router.push(target);
  }, [settings, whole, pathname]);
}
