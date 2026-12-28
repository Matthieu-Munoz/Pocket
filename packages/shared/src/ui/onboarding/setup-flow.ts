// Setup's four steps (onboarding design § Setup). The stored names stay, so
// an older app still finds a step it knows; `pots` and `groups`, no longer
// shown, reopen at the plan.
import type { SetupState } from "../../api/setup";
import type { SetupStep } from "../../domain/settings";
import type { DiscoveryRecord } from "./discovery";

export const SETUP_FLOW = [
  "start-day",
  "accounts",
  "lines",
  "already",
] as const satisfies readonly SetupStep[];
export type SetupFlowStep = (typeof SETUP_FLOW)[number];

/** The step shown for a stored one. */
export function flowStep(step: SetupStep): SetupFlowStep {
  return step === "pots" || step === "groups" ? "lines" : step;
}

/**
 * What a launch opens (onboarding design § Who sees what): the tour, then
 * setup, for a Pocket whose first step isn't saved; nothing once it is. The
 * tour is per device and never comes back alone.
 */
export function firstRunScreen(
  setup: SetupState,
  record: Pick<DiscoveryRecord, "tour">,
): "tour" | "setup" | null {
  if (setup.doneAt !== null || setup.step !== SETUP_FLOW[0]) return null;
  return record.tour ? "setup" : "tour";
}

/** Home before setup is done: one slip on a dry pocket. `begun`: step 1 is saved. */
export const setupSlip = (begun: boolean) => ({
  title: "Prépare ton premier mois",
  detail: "Quatre étapes, à ton rythme.",
  button: begun ? "Reprendre" : "Commencer",
  spoken: begun ? "Reprendre les premiers pas" : "Commencer les premiers pas",
});

/** _Étape 3 sur 4_. */
export const flowStepLabel = (step: SetupFlowStep): string =>
  `Étape ${SETUP_FLOW.indexOf(step) + 1} sur ${SETUP_FLOW.length}`;

/** Each step's title and its one sentence of help; the last one says its own. */
export const SETUP_FLOW_COPY = {
  accountsHelp: "Le solde affiché par ta banque maintenant.",
  linesHelp: "Touche ce qui revient chaque mois. Un montant suffit.",
  /** The pinned figure of step 3, and what it reads below zero. */
  margin: "Marge prévue pour un mois",
  marginOver: (amount: string) => `${amount} de trop`,
  marginNone: "—",
  otherLine: "Autre ligne",
  addToPlan: "Ajouter au plan",
  save: "Enregistrer",
  flowing: "au fil du mois",
  dayEarlier: "Un jour plus tôt",
  dayLater: "Un jour plus tard",
  /** Under _Épargne_'s amount: where the money goes. */
  savingsPot: (pot: string) => `Dans ta poche ${pot}.`,
  savingsNewPot: "Pocket crée la poche Épargne dans ton compte épargne.",
  savingsNewAccount:
    "Pocket crée un compte épargne et sa poche. Tu mettras son solde dans Comptes.",
} as const;
