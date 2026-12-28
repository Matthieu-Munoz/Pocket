// Apart from setup-steps.ts: every page asks this before it shows, and none
// of them needs the steps' code.
import {
  type DiscoveryRecord,
  firstRunScreen,
  type SetupState,
} from "@pocket/shared";

/** The step setup opens on. */
export const FIRST_SETUP_STEP = "start-day";

/** The first-run tour's page. */
export const TOUR_PATH = "/tour";

/**
 * Where the app sends an account whose setup hasn't begun (onboarding design
 * § Who sees what): the tour, once per browser, then Premiers pas, step 1.
 * The settings row starts at step 1 and step 1's _Continuer_ moves it on, so
 * "at step 1, not done" means not begun. Once begun, or left with _Terminer
 * plus tard_, nothing opens alone: Home and Plan offer to go on.
 */
export function firstRunRedirect(
  state: SetupState,
  record: Pick<DiscoveryRecord, "tour"> = { tour: true },
): string | null {
  const screen = firstRunScreen(state, record);
  if (screen === null) return null;
  return screen === "tour" ? TOUR_PATH : `/setup/${FIRST_SETUP_STEP}`;
}
