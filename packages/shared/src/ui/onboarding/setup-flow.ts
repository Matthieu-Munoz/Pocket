// Setup's four steps (onboarding design § Setup). The stored names stay, so
// an older app still finds a step it knows; `pots` and `groups`, no longer
// shown, reopen at the plan.
import type { SetupStep } from "../../domain/settings";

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
