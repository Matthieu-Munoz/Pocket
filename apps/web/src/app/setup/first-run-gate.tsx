"use client";

import { type LocalState, settingsResponseOf } from "@pocket/shared";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useFirstPullDone, useLoadedState } from "@/ui/plan/local-data";
import { OpenSetup } from "./open-setup";
import { firstRunRedirect } from "./setup-steps";

/**
 * This browser's own pages (keys-ux): the 12 words, adding a device, and
 * Réglages, which holds Synchronisation, Appareils (`/devices` redirects
 * there) and Compte Google.
 */
const DEVICE_PAGES = ["/phrase", "/pair", "/settings"];

/**
 * Where the first run sends the person, or null. Only once the store has
 * pulled to the end (`firstPullDone`): before that, a missing or partial
 * settings record may only not have arrived, and a write from Premiers pas
 * would replace the real settings on every device. Never from this
 * browser's own pages (a new Pocket's 12 words come before its budget).
 */
export function firstRunHref(
  state: LocalState,
  pulled: boolean,
  pathname = "/",
): string | null {
  if (!pulled) return null;
  if (DEVICE_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
    return null;
  const { settings } = settingsResponseOf(state);
  return firstRunRedirect({
    step: settings.setupStep,
    doneAt: settings.setupDoneAt,
  });
}

/**
 * The first-run check (setup.md § Entry points), from the local store: a
 * Pocket whose setup hasn't begun opens Premiers pas at step 1. The page
 * still renders, hidden, so `next dev` can validate it; until the store can
 * be read the page shows its own skeleton.
 */
export function FirstRunGate({ children }: { children: ReactNode }) {
  const state = useLoadedState();
  const pulled = useFirstPullDone();
  const pathname = usePathname();
  if (!state) return children;
  const setup = firstRunHref(state, pulled, pathname);
  if (!setup) return children;
  return (
    <>
      <OpenSetup href={setup} />
      <div hidden>{children}</div>
    </>
  );
}
