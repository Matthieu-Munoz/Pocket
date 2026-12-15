// Plan copy, word for word from docs/design/09-content.md and
// docs/design/screens/plan.md § Copy (never invent a string: add it there
// first). Bracketed parts of the doc are the functions' arguments. The
// schedule words (frequencies, _prélevé le_, _automatique_…), the month
// switcher's words and the spoken row labels live in `@pocket/shared`.
import { type Cents, formatMoney, withDe } from "@pocket/shared";

export const PLAN_COPY = {
  // § Figures and summaries
  income: "Revenus prévus",
  expenses: "Dépenses prévues",
  margin: "Marge prévue",
  // § Empty states, § Sentences, hints and empty states
  empty: "Ton plan est vide",
  emptyGroup: "Aucune ligne dans ce groupe",
  // § Buttons and actions; § Controls (icon buttons); § Pickers and months
  retry: "Réessayer",
  /** The local store couldn't open (09-content: Section failed to load). */
  storeFailed: "Impossible de charger cette partie.",
  previousMonth: "Mois précédent",
  nextMonth: "Mois suivant",
  thisMonth: "Ce mois-ci",
  // § Offline and sync: feature needs connection (Android)
  onlineOnly: "Disponible en ligne",
  // § Buttons and actions
  resumeSetup: "Reprendre les premiers pas",
  addLine: "Ajouter une ligne",
  newLine: "Nouvelle ligne",
  newGroup: "Nouveau groupe",
  editGroup: "Modifier le groupe",
  move: "Déplacer",
  moveUp: "Monter",
  moveDown: "Descendre",
  reorderGroups: "Réorganiser les groupes",
  archiveGroup: "Archiver le groupe",
  archiveLine: "Archiver la ligne",
  deleteLine: "Supprimer la ligne",
  archive: "Archiver",
  remove: "Supprimer",
  cancel: "Annuler",
  undo: "Annuler",
  save: "Enregistrer",
  saveAndAdd: "Enregistrer et ajouter",
  moreOptions: "Plus d’options",
  changeForMonth: "Changer pour un mois",
  thisMonthOnly: "Changer pour ce mois seulement",
  allMonths: "Changer pour tous les mois",
  // § Controls (icon buttons)
  moreActions: "Plus d’actions",
  // § Snackbars
  lineArchived: "Ligne archivée",
  lineDeleted: "Ligne supprimée",
  groupDeleted: "Groupe supprimé",
  // plan.md § Copy: the editor's fields
  name: "Nom",
  kind: "Genre",
  /** An existing line's collapsed _Genre_ row (09-content § Actions, § Labels). */
  change: "Changer",
  changeKind: "Changer le genre",
  group: "Groupe",
  amount: "Montant",
  frequency: "Fréquence",
  /** A weekly line's day (09-content § Labels; its options are `WEEK_DAY_OPTIONS`). */
  weekDay: "Jour",
  month: "Mois",
  firstMonth: "Premier mois",
  dayOfMonth: "du mois",
  from: "À partir de",
  until: "Jusqu’à",
  noEnd: "Sans fin",
  automatic: "Automatique",
  automaticHelp: "Enregistré tout seul le jour prévu.",
  subscription: "Abonnement",
  /** The _Abonnement_ switch's helper (subscriptions.md § Entry points). */
  seeAllSubscriptions: "Voir tous les abonnements",
  /** Plan's `autorenew` (pocket-controls § Icon buttons). */
  subscriptions: "Abonnements",
  rollover: "Reporter le reste au mois suivant",
  defaultAccount: "Compte par défaut",
  toPot: "Vers la poche",
  paidFromPot: "Payé avec une poche",
  pot: "Poche",
  overrides: "Montants différents",
  icon: "Icône",
  color: "Couleur",
  kindIncome: "Revenu",
  kindBill: "Charge",
  kindSpending: "Dépense courante",
  kindSavings: "Épargne",
  receivedOn: "Reçu le",
  debitedOn: "Prélevé le",
  paidOn: "Versé le",
  // Phase 4: the _Ajouter_ menu's items, plan.md § Instalment purchase and
  // § Set-aside (provision), 09-content § Labels and § Buttons and actions
  instalment: "Paiement en plusieurs fois",
  setAside: "Provision",
  totalAmount: "Montant total",
  countMode: "Nombre de mois",
  paymentsMode: "Chaque paiement",
  firstPayment: "Premier paiement",
  account: "Compte",
  forWhichBill: "Pour quelle charge ?",
  toSetAside: "À mettre de côté",
  /** After the strip's monthly amount: _29,17 € par mois_ (09-content § Screen copy). */
  perMonth: "par mois",
  since: "depuis",
  setAsideEachMonth: "Mettre de côté chaque mois",
} as const;

/** _Nouvelle poche dans Livret A_ (09-content § Labels: the set-aside pot picker). */
export const newPotIn = (account: string) => `Nouvelle poche dans ${account}`;

/**
 * _Groupe_ left unset on the instalment and set-aside forms. Not in
 * 09-content yet (reported as a copy request, after _Choisis la poche_ and
 * _Choisis le mois_).
 */
export const CHOOSE_GROUP = "Choisis le groupe";

/** _Ajouter une ligne dans Logement_ (plan.md § Accessibility). */
export const addLineIn = (group: string) => `Ajouter une ligne dans ${group}`;

/** _Montant de décembre retiré_ (09-content § Snackbars). */
export const overrideRemoved = (month: string) =>
  `Montant ${withDe(month)} retiré`;

/** _Novembre est clôturé : ses montants ne changeront pas._ */
export { monthClosedMessage } from "@pocket/shared";

/** _Le plan dépasse les revenus de {montant}._ (09-content § Months, sync…). */
export const overIncome = (cents: Cents) =>
  `Le plan dépasse les revenus de ${formatMoney(cents)}.`;

/** _Plan de décembre_, _Plan d’avril_ (plan.md § Copy, the summary region). */
export const planOf = (month: string) => `Plan ${withDe(month)}`;

/**
 * _2 lignes ne commencent qu’en mars_ (09-content § Sentences: _[n] lignes ne
 * commencent qu’en [mois]_), singular for one line.
 */
export const notStartedYet = (n: number, month: string) =>
  n === 1
    ? `1 ligne ne commence qu’en ${month}`
    : `${n} lignes ne commencent qu’en ${month}`;
