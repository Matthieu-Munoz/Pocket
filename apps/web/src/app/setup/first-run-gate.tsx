"use client";

import { type LocalState, settingsResponseOf } from "@pocket/shared";
import type { ReactNode } from "react";
import { useFirstPullDone, useLoadedState } from "@/ui/plan/local-data";
import { OpenSetup } from "./open-setup";
import { firstRunRedirect } from "./setup-steps";

/**
 * The first-run check (setup.md § Entry points), from the local store: a
 * Pocket whose setup hasn't begun opens Premiers pas at step 1. The page
 * still renders, hidden, so `next dev` can validate it; until the store can
 * be read the page shows its own skeleton.
 */
/**
 * Where the first run sends the person, or null. Only from the Pocket's own
 * settings record, or once the store has pulled to the end: a store that
 * lacks the record before that (a new browser, a pull cut short) is not a
 * fresh Pocket, and a write from Premiers pas would replace the real
 * settings on every device.
 */
export function firstRunHref(
  state: LocalState,
  pulled: boolean,
): string | null {
  if (!pulled && state.all("settings").length === 0) return null;
  const { settings } = settingsResponseOf(state);
  return firstRunRedirect({
    step: settings.setupStep,
    doneAt: settings.setupDoneAt,
  });
}

export function FirstRunGate({ children }: { children: ReactNode }) {
  const state = useLoadedState();
  const pulled = useFirstPullDone();
  if (!state) return children;
  const setup = firstRunHref(state, pulled);
  if (!setup) return children;
  return (
    <>
      <OpenSetup href={setup} />
      <div hidden>{children}</div>
    </>
  );
}
