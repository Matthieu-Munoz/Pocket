// Where setup's routes go (setup.md § Entry points, plan 2026-12-09 § Wave
// 3a decisions): launch opens the tour, then setup, only at the start-day step;
// an unknown step goes to the resume step; a finished setup is never shown
// again, save its last step to start the first month again (owner round 4).
import {
  addMonths,
  type DiscoveryRecord,
  firstRunScreen,
  type IsoDate,
  type MonthStartRule,
  monthOf,
  type Settings,
  type SetupPatch,
  type SetupState,
} from "@pocket/shared";
import {
  finishLaterPatch,
  parseStep,
  resumeStep,
  SETUP_PHASE_STEPS,
  type SetupPhaseStep,
} from "./steps";

/** _Commencer_ opens Home on the current month (setup.md § Steps). */
export const SETUP_DONE_TARGET = "/";

/**
 * Leaving setup lands where _Reprendre les premiers pas_ is offered: Home's
 * empty state (home.md § States: Empty, before setup).
 */
export const SETUP_EXIT_TARGET = "/";

/** The setup state the cached settings hold. */
export function setupStateOf(
  settings: Pick<Settings, "setupStep" | "setupDoneAt">,
): SetupState {
  return { step: settings.setupStep, doneAt: settings.setupDoneAt };
}

/** The route the app opens on launch, or null to stay on the tabs. */
export function launchTarget(
  settings: Pick<Settings, "setupStep" | "setupDoneAt">,
  record: Pick<DiscoveryRecord, "tour">,
) {
  const next = firstRunScreen(setupStateOf(settings), record);
  if (next === null) return null;
  return next === "tour" ? "/tour" : "/setup/start-day";
}

export type StepGuard = { show: SetupPhaseStep } | { redirect: string };

/** What `/setup/[step]` does with its parameter. */
export function stepGuard(
  param: string | string[] | undefined,
  state: SetupState,
  steps: readonly SetupPhaseStep[],
  /** The first month can start again (`canRestart`): the last step opens for it. */
  restart = false,
): StepGuard {
  const step = parseStep(param);
  if (state.doneAt !== null) {
    return restart && step === "already"
      ? { show: step }
      : { redirect: SETUP_DONE_TARGET };
  }
  if (step && steps.includes(step)) return { show: step };
  const resume = resumeStep(state, steps) ?? SETUP_PHASE_STEPS[0];
  return { redirect: `/setup/${resume}` };
}

/**
 * The rules setup plans with: the stored ones, or before step 1 is saved the
 * 5th step 1 offers (as the web's setup page does).
 */
export function rulesForSetup(
  rules: MonthStartRule[],
  today: IsoDate,
): MonthStartRule[] {
  return rules.length > 0
    ? rules
    : [{ fromMonth: addMonths(monthOf(today), -1), startDay: 5 }];
}

/** Where _Reprendre les premiers pas_ goes; null once setup is done. */
export function resumeTarget(
  state: SetupState,
  steps: readonly SetupPhaseStep[],
): string | null {
  const step = resumeStep(state, steps);
  return step ? `/setup/${step}` : null;
}

/** `close`: what to store (before step 1 is saved), then where to go. */
export function closeTarget(state: SetupState): {
  patch: SetupPatch | null;
  to: string;
} {
  return { patch: finishLaterPatch(state), to: SETUP_EXIT_TARGET };
}
