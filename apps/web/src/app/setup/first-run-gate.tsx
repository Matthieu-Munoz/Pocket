"use client";

import { type LocalState, settingsResponseOf } from "@pocket/shared";
import type { ReactNode } from "react";
import { usePathname } from "@/lib/route";
import { useDiscovery, useTourLater } from "@/ui/discover/device-record";
import { useFirstPullDone, useLoadedState } from "@/ui/plan/local-data";
import { firstRunRedirect } from "./first-run";
import { OpenSetup } from "./open-setup";

/**
 * This browser's own pages (keys-ux): the 12 words and Réglages, which
 * holds Synchronisation, Appareils (`/devices` redirects there) and Compte
 * Google.
 */
const DEVICE_PAGES = ["/phrase", "/settings"];

/**
 * Where the first run sends the person, or null. Only once the store has
 * pulled to the end (`firstPullDone`): before that, a missing or partial
 * settings record may only not have arrived, and a write from Premiers pas
 * would replace the real settings on every device. Never from this
 * browser's own pages (a new Pocket's 12 words come before its budget), nor
 * for the session once the tour's _Plus tard_ was pressed.
 */
export function firstRunHref(
  state: LocalState,
  pulled: boolean,
  /** What this browser remembers: the tour seen, and _Plus tard_. */
  device: { tour: boolean; later: boolean },
  pathname = "/",
): string | null {
  if (!pulled || device.later) return null;
  if (DEVICE_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
    return null;
  const { settings } = settingsResponseOf(state);
  return firstRunRedirect(
    { step: settings.setupStep, doneAt: settings.setupDoneAt },
    device,
  );
}

/**
 * The first-run check (setup.md § Entry points), from the local store: a
 * Pocket whose setup hasn't begun opens the tour, then Premiers pas at step
 * 1. The page
 * still renders, hidden, so `next dev` can validate it; until the store can
 * be read the page shows its own skeleton.
 */
export function FirstRunGate({ children }: { children: ReactNode }) {
  const state = useLoadedState();
  const pulled = useFirstPullDone();
  const pathname = usePathname();
  const { tour } = useDiscovery();
  const later = useTourLater();
  if (!state) return children;
  const setup = firstRunHref(state, pulled, { tour, later }, pathname);
  if (!setup) return children;
  return (
    <>
      <OpenSetup href={setup} />
      <div hidden>{children}</div>
    </>
  );
}
