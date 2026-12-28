// Setup's four steps and the pure parts of their content (setup.md). Mirrors
// the web's setup-steps.ts; the launch redirect is Android's own (Phase 3
// Task P1).
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  FIRST_MONTH_COPY,
  flowStep,
  type IsoDate,
  makeMonthKey,
  monthName,
  monthOf,
  parseMonthKey,
  SETUP_FLOW,
  SETUP_FLOW_COPY,
  type SetupFlowStep,
  type SetupPatch,
  type SetupState,
  type SetupStep,
  spokenRange,
  withDe,
} from "@pocket/shared";

/** Every step, in order (setup.md § Steps), whatever the day. */
export const SETUP_PHASE_STEPS = SETUP_FLOW;
export type SetupPhaseStep = SetupFlowStep;

export const nextStep = (step: SetupPhaseStep): SetupPhaseStep | null =>
  SETUP_FLOW[SETUP_FLOW.indexOf(step) + 1] ?? null;

export const previousStep = (step: SetupPhaseStep): SetupPhaseStep | null =>
  SETUP_FLOW[SETUP_FLOW.indexOf(step) - 1] ?? null;

/** The steps setup had: a link or an older app may still name them. */
const FORMER: readonly SetupStep[] = ["pots", "groups"];

/** A route's `[step]`, or null when it names no step. */
export function parseStep(
  value: string | string[] | undefined,
): SetupPhaseStep | null {
  const step = [...SETUP_FLOW, ...FORMER].find((s) => s === value);
  return step ? flowStep(step) : null;
}

/**
 * The step setup opens on: the stored one; step 1 when setup was left for
 * later before step 1 was saved (no step). Null once finished.
 */
export function resumeStep(
  state: SetupState,
  steps: readonly SetupPhaseStep[],
): SetupPhaseStep | null {
  if (state.doneAt !== null) return null;
  const step = flowStep(state.step ?? SETUP_PHASE_STEPS[0]);
  return steps.includes(step) ? step : (steps[steps.length - 1] ?? null);
}

/**
 * Where the app opens on launch (setup.md § Entry points: "when no setup
 * exists"): step 1, while step 1 hasn't been saved. A setup left halfway is
 * resumed from Home's and Plan's empty states (_Reprendre les premiers pas_,
 * `resumeStep`), not on launch. Mirrors the web's `firstRunRedirect`.
 */
export function launchRedirect(state: SetupState): string | null {
  const first = SETUP_PHASE_STEPS[0];
  return state.doneAt === null && state.step === first
    ? `/setup/${first}`
    : null;
}

/**
 * Leaving setup (`close`, the web's _Terminer plus tard_) before step 1 is
 * done marks setup as left for later (no step, not done: Home resumes it at
 * step 1), so the app stops opening it on launch. Further on, the stored step stays as it is.
 */
export function finishLaterPatch(state: SetupState): SetupPatch | null {
  return state.doneAt === null && state.step === SETUP_PHASE_STEPS[0]
    ? { step: null }
    : null;
}

/** Each step's title (setup.md § Steps), the h1. */
export const STEP_TITLES: Record<SetupPhaseStep, string> = {
  "start-day": "Quand commence ton mois\u202f?",
  accounts: "Tes comptes aujourd’hui",
  lines: "Ton plan",
  already: FIRST_MONTH_COPY.title,
};

/** Each step's one sentence of help (09-content § Setup); the last one with nothing to come has its own. */
export const STEP_HELP: Record<SetupPhaseStep, string> = {
  "start-day": "Le jour où ta paie arrive, en général.",
  accounts: SETUP_FLOW_COPY.accountsHelp,
  lines: SETUP_FLOW_COPY.linesHelp,
  already: FIRST_MONTH_COPY.help,
};

/**
 * Step 1's live preview: the budget month today falls in with the chosen
 * start day, as `POST settings/start-day` will store it during setup, and the
 * day 29–31 note for février.
 */
export function startDayPreview(
  today: IsoDate,
  startDay: number,
): { sentence: string; february: string | null } {
  const probe = [{ fromMonth: addMonths(monthOf(today), -1), startDay }];
  const month = budgetMonthOf(today, probe);
  const rules = [{ fromMonth: month, startDay }];
  const range = budgetMonthRange(month, rules);
  const [, m] = parseMonthKey(month);
  const sentence = `Ton mois ${withDe(monthName(m, "long"))} ${spokenRange(range).replace(/^du /, "ira du ")}.`;
  let february: string | null = null;
  if (startDay >= 29) {
    const [year, current] = parseMonthKey(month);
    const feb = makeMonthKey(current < 2 ? year : year + 1, 2);
    const { start } = budgetMonthRange(feb, rules);
    const day = Number(start.slice(8));
    if (day !== startDay) {
      february = `En février, ton mois commencera le ${day}.`;
    }
  }
  return { sentence, february };
}
