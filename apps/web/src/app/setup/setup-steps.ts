// Setup's four steps and the pure parts of their content (setup.md).
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  FIRST_MONTH_COPY,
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
  spokenRange,
  withDe,
} from "@pocket/shared";

export const nextStep = (step: SetupFlowStep): SetupFlowStep | null =>
  SETUP_FLOW[SETUP_FLOW.indexOf(step) + 1] ?? null;

export const previousStep = (step: SetupFlowStep): SetupFlowStep | null =>
  SETUP_FLOW[SETUP_FLOW.indexOf(step) - 1] ?? null;

/**
 * _Terminer plus tard_ before step 1 is done marks setup as left for later
 * (no step, not done: Plan resumes it at step 1), so the app stops sending
 * the account back to it. Further on, the stored step stays as it is.
 */
export function finishLaterPatch(state: SetupState): SetupPatch | null {
  return state.doneAt === null && state.step === SETUP_FLOW[0]
    ? { step: null }
    : null;
}

/** Each step's title (setup.md § Steps), the h1. */
export const STEP_TITLES: Record<SetupFlowStep, string> = {
  "start-day": "Quand commence ton mois\u202f?",
  accounts: "Tes comptes aujourd’hui",
  lines: "Ton plan",
  already: FIRST_MONTH_COPY.title,
};

/** Each step's one sentence of help (09-content § Setup); the last one says its own. */
export const STEP_HELP: Record<Exclude<SetupFlowStep, "already">, string> = {
  "start-day": "Le jour où ta paie arrive, en général.",
  accounts: SETUP_FLOW_COPY.accountsHelp,
  lines: SETUP_FLOW_COPY.linesHelp,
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
