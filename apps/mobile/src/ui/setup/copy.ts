// Setup copy, word for word from docs/design/09-content.md and
// docs/design/screens/setup.md § Copy (never invent a string: add it there
// first). Step titles and names are in steps.ts, as on the web.
import type { AccountKind } from "@pocket/shared";
import type { SetupPhaseStep } from "./steps";

export const SETUP_COPY = {
  continue: "Continuer",
  skip: "Passer",
  start: "Commencer",
  close: "Fermer",
  save: "Enregistrer",
  saveAndAdd: "Enregistrer et ajouter",
  // Step 1
  firstOfMonth: "Le 1er du mois",
  fifth: "Le 5",
  otherDay: "Un autre jour",
  startDay: "Début du mois",
  // Step 2
  name: "Nom",
  balanceToday: "Solde aujourd’hui",
  leftToPay: "Reste à payer",
  monthly: "Mensualité",
  debitedOn: "Prélevé le",
  until: "Jusqu’à",
  noEnd: "Sans fin",
  defaultAccount: "Compte par défaut",
  // Step 3
  createPot: "Créer une poche",
  editPot: "Modifier la poche",
  inAccount: "Dans le compte",
  target: "Objectif",
  month: "Mois",
  icon: "Icône",
  noSavingsAccount: "Ajoute d’abord un compte épargne pour créer une poche.",
  // Step 4
  newGroup: "Nouveau groupe",
  // Step 5
  addLine: "Ajouter une ligne",
  newLine: "Nouvelle ligne",
  noIncome: "Sans revenu prévu, le reste à dépenser sera négatif.",
  // Step 6
  incomeAndBills: "Revenus et dépenses à date fixe",
  spentDayToDay: "Déjà dépensé au quotidien",
  detailByLine: "Détailler par ligne",
  leftToSpendToday: "Reste à dépenser aujourd’hui",
  editAmount: "Modifier le montant",
} as const;

/** Each step's one sentence of help (setup.md § Steps); step 6's is `sinceSentence`. */
export const STEP_HELP: Record<Exclude<SetupPhaseStep, "already">, string> = {
  "start-day": "Le jour où ta paie arrive, en général.",
  accounts:
    "Le solde affiché par ta banque maintenant. Pas besoin d’historique.",
  pots: "Une poche met de l’argent de côté pour un projet. Elle vit dans un compte épargne.",
  groups: "Coche ceux qui te servent. Tu pourras en ajouter d’autres.",
  lines: "Ce que tu prévois chaque mois : paie, loyer, courses…",
};

/** Account types (09-content § Accounts) and their add chips (setup.md § Step 2). */
export const ACCOUNT_KIND_LOOK: Record<
  AccountKind,
  { label: string; chip: string; icon: string }
> = {
  current: {
    label: "Compte courant",
    chip: "Compte courant",
    icon: "account_balance",
  },
  savings: { label: "Compte épargne", chip: "Compte épargne", icon: "savings" },
  mealVoucher: {
    label: "Carte titres-restaurant",
    chip: "Titres-restaurant",
    icon: "restaurant",
  },
  cash: { label: "Espèces", chip: "Espèces", icon: "payments" },
  loan: { label: "Prêt", chip: "Prêt", icon: "request_quote" },
};

export const ACCOUNT_KIND_ORDER: readonly AccountKind[] = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
  "loan",
];

/** _Utilisé par 2 lignes_: why step 4's group can't be unchecked (audit S10). */
export const usedByLines = (n: number) =>
  n === 1 ? "Utilisé par 1 ligne" : `Utilisé par ${n} lignes`;

/** _Modifier le solde de Livret A_ (09-content § Controls). */
export const editBalanceOf = (account: string) =>
  `Modifier le solde de ${account}`;

/** _Marge prévue en décembre_. */
export const marginIn = (month: string) => `Marge prévue en ${month}`;

/**
 * _Étape 5 sur 6, Ton plan._ (setup.md § Accessibility); a title that ends
 * with its own mark (_Quand commence ton mois ?_) gets no period (MF-1).
 */
export const titleLabel = (progress: string, title: string) =>
  /[.?!]$/.test(title) ? `${progress}, ${title}` : `${progress}, ${title}.`;
