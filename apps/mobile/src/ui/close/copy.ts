// The month close's fixed strings on Android (09-content § Month close,
// § Copy library, § Screen copy; month-close.md § Copy). The sentences both
// apps build come from `@pocket/shared`'s close helpers; these are the ones
// it doesn't carry yet.
export const CLOSE_SCREEN_COPY = {
  close: "Clôture",
  steps: {
    due: "Toujours à valider",
    lines: "Lignes",
    leftover: "Reste du mois",
  },
  dueBody: "Ces éléments comptent encore au montant prévu.",
  validate: "Valider",
  skip: "Pas ce mois-ci",
  continue: "Continuer",
  allLines: "Toutes les lignes",
  unplanned: "Hors plan",
  kinds: {
    income: "Revenus",
    bill: "Charges",
    spending: "Dépenses courantes",
    savings: "Épargne",
  },
  asPlanned: "Comme prévu",
  nothingSpent: "Rien dépensé",
  firstMonth: "Inclut ce qui s’est passé avant Pocket.",
  toPot: "Mettre dans une poche",
  toPotBody: "Un virement à faire du compte courant vers la poche.",
  cover: "Couvrir avec une poche",
  coverBody: "Un virement à faire de la poche vers le compte courant.",
  noPots: "Crée d’abord une poche",
  createPot: "Créer une poche",
  pot: "Poche",
  online: "Disponible en ligne",
  offline: "Pas de connexion. La clôture se fera en ligne.",
  loading: "Calcul du mois…",
  reopen: "Rouvrir",
  reopenBody:
    "Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.",
  cancel: "Annuler",
  retry: "Réessayer",
  moreActions: "Plus d’options",
} as const;
