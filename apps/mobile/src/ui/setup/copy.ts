// Setup copy, word for word from docs/design/09-content.md and
// docs/design/screens/setup.md § Copy (never invent a string: add it there
// first). Step titles and help are in steps.ts, as on the web; the words of
// steps 2 and 3 are SETUP_FLOW_COPY's, shared.
import type { AccountKind } from "@pocket/shared";

export const SETUP_COPY = {
  continue: "Continuer",
  start: "Commencer",
  previous: "Étape précédente",
  later: "Terminer plus tard",
  back: "Retour",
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
  noAccount: "Ajouter un compte",
  // Step 3
  newLine: "Nouvelle ligne",
  // Comptes' own pot form
  inAccount: "Dans le compte",
  target: "Objectif",
  month: "Mois",
  icon: "Icône",
  noSavingsAccount: "Ajoute d’abord un compte épargne pour créer une poche.",
} as const;

/** Account types (09-content § Accounts) and step 2's choices (setup.md § Step 2). */
export const ACCOUNT_KIND_LOOK: Record<
  AccountKind,
  { label: string; pick: string; icon: string }
> = {
  current: {
    label: "Compte courant",
    pick: "Compte courant",
    icon: "account_balance",
  },
  savings: { label: "Compte épargne", pick: "Compte épargne", icon: "savings" },
  mealVoucher: {
    label: "Carte titres-restaurant",
    pick: "Titres-restaurant",
    icon: "restaurant",
  },
  cash: { label: "Espèces", pick: "Espèces", icon: "payments" },
  loan: { label: "Prêt", pick: "Prêt", icon: "request_quote" },
};

/**
 * _Étape 3 sur 4, Ton plan._ (setup.md § Accessibility); a title that ends
 * with its own mark (_Quand commence ton mois ?_) gets no period (MF-1).
 */
export const titleLabel = (progress: string, title: string) =>
  /[.?!]$/.test(title) ? `${progress}, ${title}` : `${progress}, ${title}.`;
