// UI copy used by the app shell, word for word from
// docs/design/09-content.md (never invent a string: add it there first).
// Error messages shared with the server come from `@pocket/shared`.
export const COPY = {
  // § Navigation and titles
  tabs: {
    home: "Accueil",
    activity: "Activité",
    plan: "Plan",
    accounts: "Comptes",
  },
  // § Component copy
  loading: "Chargement…",
  // § Confirmation dialogs: leaving a form with changes
  discard: {
    title: "Abandonner les modifications ?",
    confirm: "Abandonner",
    keep: "Continuer l’édition",
  },
  // § Controls, § Errors and § Forms: the field family's own words
  field: {
    optional: "(facultatif)",
    clear: "Effacer",
    chooseDate: "Choisir une date",
    confirmDate: "OK",
    cancel: "Annuler",
    amountMissing: "Indique un montant",
    amountZero: "Le montant doit être supérieur à 0",
    amountTooLarge: "Montant trop élevé",
    amountDecimals: "Deux chiffres après la virgule au maximum",
  },
} as const;
