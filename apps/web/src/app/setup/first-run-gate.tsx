"use client";

import { settingsResponseOf } from "@pocket/shared";
import type { ReactNode } from "react";
import { useLoadedState } from "@/ui/plan/local-data";
import { OpenSetup } from "./open-setup";
import { firstRunRedirect } from "./setup-steps";

/**
 * The first-run check (setup.md § Entry points), from the local store: a
 * Pocket whose setup hasn't begun opens Premiers pas at step 1. The page
 * still renders, hidden, so `next dev` can validate it; until the store can
 * be read the page shows its own skeleton.
 */
export function FirstRunGate({ children }: { children: ReactNode }) {
  const state = useLoadedState();
  if (!state) return children;
  const { settings } = settingsResponseOf(state);
  const setup = firstRunRedirect({
    step: settings.setupStep,
    doneAt: settings.setupDoneAt,
  });
  if (!setup) return children;
  return (
    <>
      <OpenSetup href={setup} />
      <div hidden>{children}</div>
    </>
  );
}
