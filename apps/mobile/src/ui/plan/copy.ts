// Plan copy, word for word from docs/design/09-content.md and
// docs/design/screens/plan.md § Copy (never invent a string: add it there
// first). Bracketed parts of the doc are the functions' arguments. The
// schedule words (frequencies, _prélevé le_, _automatique_…), the month
// switcher's words and the spoken row labels live in `@pocket/shared`.
import {
  type Cents,
  formatMoney,
  NARROW_NBSP,
  NBSP,
  plural,
  withDe,
} from "@pocket/shared";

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
  storeFailed: "Cette partie n’a pas pu s’afficher. Réessaie.",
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
  // A line's own icon (D14.6): the choice that keeps its group's. The scope
  // brief's wording (AUDIT/d14), not yet in 09-content: owner to confirm.
  groupIcon: "Celle du groupe",
  color: "Couleur",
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
  forWhichBill: "Pour quelle dépense ?",
  toSetAside: "À mettre de côté",
  /** After the strip's monthly amount: _29,17 € par mois_ (09-content § Screen copy). */
  perMonth: "par mois",
  since: "depuis",
  setAsideEachMonth: "Mettre de côté chaque mois",

  // The board (plan.md § Pocket, § Projection; the Plan lock)
  short: "Il manque",
  /** The limit on a bar past the money in. */
  limitIncome: "tes revenus",
  limitBudget: "ton budget",
  /** _Sur tes comptes au départ : 120 €_ (an opening balance). */
  openingOn: (amount: string) => `Sur tes comptes au départ${NBSP}: ${amount}`,
  startWithIncome: "Commence par ce que tu gagnes.",
  tooTightNow: "Le plan est trop juste",
  /** _Mars est trop juste_. */
  tooTight: (Month: string) => `${Month} est trop juste`,
  takeFromAnother: "Prends sur une autre ligne",
  /** No line can cover it. */
  adjustPlan: "Ajuste les montants de ton plan",
  /** _Il manque 120 €_. */
  missing: (amount: string) => `Il manque ${amount}`,
  choose: "Choisir",
  see: "Voir",
  /** _3 lignes_ under a folded group. */
  lines: (n: number) => `${n} ${plural(n, "ligne")}`,
  monthByMonth: "Mois après mois",
  openAhead: "Mois après mois. Ouvrir À venir",
  changes: "Ce qui change",
  seeAll: "Tout voir",
  seeLess: "Voir moins",
  archivedLines: "Lignes archivées",
  /** _Trouver 120 €_: the sheet that covers a short month. */
  find: (amount: string) => `Trouver ${amount}`,
  whichLine: `Sur quelle ligne les prendre, chaque mois${NARROW_NBSP}?`,
} as const;

/** The line editor's own words (plan.md § Line editor). */
export const EDITOR_COPY = {
  amountInEuros: "Montant en euros",
  more: "Augmenter",
  less: "Diminuer",
  /** The history's last column. */
  planned: "prévu",
  /** _Prévoir 120 €_. */
  plan: (amount: string) => `Prévoir ${amount}`,
  addToPlan: "Ajouter au plan",
  /** _Marge de mars_, _Marge d’avril_. */
  marginOf: (month: string) => `Marge ${withDe(month)}`,
  period: {
    monthly: "par mois",
    weekly: "par semaine",
    yearly: "par an",
    every2: "tous les 2 mois",
    every3: "tous les 3 mois",
    every6: "tous les 6 mois",
  },
  /** _en mars_. */
  inMonth: (month: string) => `en ${month}`,
  /** _, soit 140 € en mars_. */
  soit: (amount: string, month: string) => `, soit ${amount} en ${month}`,
  /** _, et 30 € reportés de février_. */
  carried: (amount: string, month: string) =>
    `, et ${amount} reportés de ${month}`,
  /** _Encore 3 024 € à rembourser, jusqu’en mars 2029_. */
  stillToRepay: (amount: string, until: string) =>
    `Encore ${amount} à rembourser, jusqu’en ${until}`,
  until: (when: string) => `Jusqu’en ${when}`,
} as const;

/** Plan's screens' own words: the header, the new-line menu, the forms. */
export const PLAN_SCREENS_COPY = {
  groups: "Groupes",
  addLineToPlan: "Ajouter une ligne au plan",
  line: "Ligne",
  instalmentPurchase: "Achat en plusieurs fois",
  setAsideForBill: "Provision pour une facture",
  newSetAside: "Nouvelle provision",
  instalmentPlaceholder: "Ordinateur",
  setAsidePlaceholder: "Assurance auto",
  paidIn: "Payé en",
  toPayIn: "À payer en",
  from: "À partir de",
  when: "Quand",
  recorded: "Noté",
  recordedAuto: "Tout seul, le jour prévu",
  recordedManual: "Quand je valide",
  zeroMonthFirst: "Enregistre le mois à zéro avant les autres changements.",
  total: "au total",
  /** _au total, soit 4 fois 300 € (la dernière, 299 €), jusqu’en mars_. */
  totalIn: (
    count: number,
    each: string,
    last: string | null,
    through: string,
  ) =>
    `au total, soit ${count} fois ${each}${last ? ` (la dernière, ${last})` : ""}, jusqu’en ${through}`,
  billToPrepare: "la facture à préparer",
  /** _à payer en juin. Mets de côté 50 € par mois._ */
  toPayInSetAside: (month: string, monthly: string) =>
    `à payer en ${month}. Mets de côté ${monthly} par mois.`,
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
