// Apart from setup-steps.ts: every page asks this before it shows, and none
// of them needs the steps' code.
import type { SetupState } from "@pocket/shared";

/** The step setup opens on. */
export const FIRST_SETUP_STEP = "start-day";

/**
 * Where the app sends an account whose setup hasn't begun: Premiers pas,
 * step 1 (setup.md § Entry points: on first run, when no setup exists). The settings row starts at step 1 and step 1's
 * _Continuer_ moves it on, so "at step 1, not done" means not begun. Once
 * begun, or left with _Terminer plus tard_, Plan's empty state offers
 * _Reprendre les premiers pas_ instead.
 */
export function firstRunRedirect(state: SetupState): string | null {
  return state.doneAt === null && state.step === FIRST_SETUP_STEP
    ? `/setup/${FIRST_SETUP_STEP}`
    : null;
}
