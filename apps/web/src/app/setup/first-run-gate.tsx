"use client";

import {
  firstRunScreen,
  type LocalState,
  settingsResponseOf,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { usePathname } from "@/lib/route";
import { useFirstPullDone, useLoadedState } from "@/ui/plan/local-data";

/**
 * This browser's own pages (keys-ux): the 12 words and Réglages, which
 * holds Synchronisation, Appareils (`/devices` redirects there) and Compte
 * Google.
 */
const DEVICE_PAGES = ["/phrase", "/settings"];

/**
 * Whether the first run is still ahead. Only once the store has pulled to the
 * end (`firstPullDone`): before that, a missing or partial settings record
 * may only not have arrived, and a write from Premiers pas would replace the
 * real settings on every device. Never from this browser's own pages (a new
 * Pocket's 12 words come before its budget).
 */
export function isFirstRun(
  state: LocalState,
  pulled: boolean,
  pathname = "/",
): boolean {
  if (!pulled) return false;
  if (DEVICE_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
    return false;
  const { settings } = settingsResponseOf(state);
  return (
    firstRunScreen(
      { step: settings.setupStep, doneAt: settings.setupDoneAt },
      { tour: true },
    ) !== null
  );
}

/**
 * Opens what comes first (setup.md § Entry points), or stays with `onStay`.
 * Asked at each showing: the layout Next kept hidden during the tour comes
 * back with _Plus tard_ said. It navigates once mounted rather than throwing
 * a redirect while rendering: a throw after the shell has streamed stops
 * `next dev` from validating the route. Every page carries the gate and
 * almost none opens it, so the answer is in a file of its own; should it not
 * load, the page shows.
 */
function OpenFirstRun({ onStay }: { onStay: () => void }) {
  const router = useRouter();
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per showing.
  useEffect(() => {
    let shown = true;
    import("@/ui/tour/first-run-href")
      .then((m) => m.firstRunHref())
      .catch(() => null)
      .then((href) => {
        if (shown) href ? router.replace(href) : onStay();
      });
    return () => {
      shown = false;
    };
  }, []);
  return null;
}

/**
 * The first-run check (setup.md § Entry points), from the local store: a
 * Pocket whose setup hasn't begun opens the tour, then Premiers pas at step
 * 1, unless _Plus tard_ was pressed in this session. The page still renders,
 * hidden, so `next dev` can validate it; until the store can be read the page
 * shows its own skeleton.
 */
export function FirstRunGate({ children }: { children: ReactNode }) {
  const state = useLoadedState();
  const pulled = useFirstPullDone();
  const pathname = usePathname();
  const [stays, setStays] = useState(false);
  if (!state || stays || !isFirstRun(state, pulled, pathname)) return children;
  return (
    <>
      <OpenFirstRun onStay={() => setStays(true)} />
      <div hidden>{children}</div>
    </>
  );
}
