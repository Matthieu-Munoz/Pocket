// The month close's screen strings on the web (month-close.md § Copy, from
// docs/design/09-content.md § Month close, § Screen copy). The sentences
// both apps build come from @pocket/shared's ui/close.ts; these fixed labels
// aren't there yet (contract change request in the lane's report: move them
// into CLOSE_COPY so Android reads the same ones).
import { capitalize, type MonthKey, monthName } from "@pocket/shared";

export const CLOSE_TEXT = {
  steps: {
    due: "Toujours à valider",
    lines: "Lignes",
    leftover: "Reste du mois",
  },
  dueBody: "Ces éléments comptent encore au montant prévu.",
  skip: "Pas ce mois-ci",
  validate: "Valider",
  columns: {
    line: "Ligne",
    real: "Réel",
    planned: "Prévu",
    diff: "Différence",
  },
  kinds: {
    income: "Revenus",
    bill: "Charges",
    spending: "Dépenses courantes",
    savings: "Épargne",
    unplanned: "Hors plan",
  },
  allLines: "Toutes les lignes",
  next: "Continuer",
  asPlanned: "Comme prévu",
  nothingSpent: "Rien dépensé",
  firstMonth: "Inclut ce qui s’est passé avant Pocket.",
  toPot: "Mettre dans une poche",
  coverFromPot: "Couvrir avec une poche",
  toPotConsequence: "Un virement à faire du compte courant vers la poche.",
  fromPotConsequence: "Un virement à faire de la poche vers le compte courant.",
  noPots: "Crée d’abord une poche",
  createPot: "Créer une poche",
  pot: "Poche",
  loading: "Calcul du mois…",
  reopen: "Rouvrir",
  reopenBody:
    "Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.",
  cancel: "Annuler",
  more: "Plus d’options",
  serverDown: "Le serveur ne répond pas. Réessaie dans un moment.",
  retry: "Réessayer",
  seeClose: "Voir la clôture",
} as const;

/** _novembre_. */
export function monthWord(month: MonthKey): string {
  return monthName(Number(month.slice(5, 7)), "long");
}

/** _Clôture de novembre_ (h1). */
export function closeTitle(month: MonthKey): string {
  return `Clôture de ${monthWord(month)}`;
}

/** _Clôturer novembre_. */
export function closeAction(month: MonthKey): string {
  return `Clôturer ${monthWord(month)}`;
}

/** _Rouvrir novembre ?_ */
export function reopenTitle(month: MonthKey): string {
  return `Rouvrir ${monthWord(month)} ?`;
}

/** _Novembre_: the closed summary's title. */
export function summaryTitle(month: MonthKey): string {
  return capitalize(monthWord(month));
}

/**
 * _Les 2 éléments restants ne seront pas comptés._ 09-content has no
 * singular form: with one item left the note waits for one (contract
 * change request), rather than reading _Les 1 éléments_.
 */
export function remainingNotCounted(n: number): string | null {
  return n >= 2 ? `Les ${n} éléments restants ne seront pas comptés.` : null;
}
