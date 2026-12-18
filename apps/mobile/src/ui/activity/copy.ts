// Activity copy, word for word from docs/design/09-content.md and
// docs/design/screens/activity.md § Copy (never invent a string: add it
// there first). French typography: U+00A0 before `:`, U+202F before `?` and
// inside « ». Bracketed parts of the doc are the functions' arguments.
import {
  type Cents,
  formatMoney,
  NARROW_NBSP,
  NBSP,
  plural,
} from "@pocket/shared";

export const ACTIVITY_COPY = {
  // § Component copy, Rows and progress: day headers
  today: "Aujourd’hui",
  yesterday: "Hier",
  // Glossary; § Screen copy, Operation details and meta
  beforePocket: "Avant Pocket",
  unplanned: "Hors plan",
  adjustment: "Ajustement de solde",
  transferTo: "Virement vers",
  refund: "Remboursement",
  automatic: "Automatique",
  /** § Add and transactions: Auto-logged, screen reader. */
  automaticSpoken: "enregistrée automatiquement",
  paidWithPot: "Payée avec la poche",
  countsFor: "Compte pour",
  /** § Offline and sync: pending and failed markers. */
  notSentYet: "Pas encore envoyée",
  notSent: "Pas envoyée",
  /** activity.md § Copy: _2 580,00 € entrés_ (day header income). */
  incomeWord: "entrés",
  /** activity.md § Accessibility: _Aujourd’hui, 228 euros 90 dépensés._ */
  spentSpoken: "dépensés",
  /** Spoken transfer: _du compte courant vers le Livret A_. */
  towards: "vers",
  // § Empty states
  emptyMonth: "Rien ce mois-ci pour l’instant",
  addExpense: "Ajouter une dépense",
  // activity.md § Filtered by a line: the header's text button.
  add: "Ajouter",
  clearSearch: "Effacer la recherche",
  clearFilters: "Effacer les filtres",
  noResultsFilters: "Aucune opération avec ces filtres",
  // § Search
  searchPlaceholder: "Rechercher une opération",
  search: "Rechercher",
  back: "Retour",
  accountChip: "Compte",
  // Type filter values (glossary)
  types: {
    expense: "Dépense",
    income: "Revenu",
    refund: "Remboursement",
    transfer: "Virement",
    adjustment: "Ajustement",
    beforePocket: "Avant Pocket",
  },
  // § Snackbars; § Add and transactions
  expenseDeleted: "Dépense supprimée",
  operationDeleted: "Opération supprimée",
  undo: "Annuler",
  // § Buttons and actions; § Controls (icon buttons)
  edit: "Modifier",
  remove: "Supprimer",
  retry: "Réessayer",
  moreActions: "Plus d’actions",
  // Transaction detail (activity.md § Transaction detail; § Field labels)
  from: "De",
  to: "Vers",
  description: "Description",
  /** A named operation with a line: the line, read-only, first (§ Field labels). */
  line: "Ligne",
  /** Under a named expense's amount with no line (§ Operation details and meta). */
  unplannedKind: {
    expense: "Dépense hors plan",
    refund: "Remboursement hors plan",
  },
  tags: "Étiquettes",
  paidWith: "Payée avec",
  pot: "Poche",
  /** _Épargne : [ligne], [mois]_ (§ Operation details and meta). */
  savings: "Épargne",
  /** _Enregistrée toute seule le [date]_. */
  loggedItself: "Enregistrée toute seule le",
  /** _Ajoutée le [date] à [heure]_. */
  addedOn: "Ajoutée le",
  /** The filter a closed month's _Modifié après clôture_ opens (wave 5d). */
  addedAfterClose: "Ajoutée après clôture",
  /** A row's subtitle after the month's close (activity.md § Closed month). */
  addedAfterClosing: "ajoutée après la clôture",
  changedAfterClosing: "modifiée après la clôture",
  /** A transfer's row: _Vers Voyage_ (09-content § Past transfers). */
  toward: "Vers",
  /** A weekly line's header (activity.md § Filtered by a line). */
  thisWeek: "Cette semaine",
  /** Search's choices before typing (activity.md § Search and filters). */
  linesHeading: "Lignes",
  accountsHeading: "Comptes",
  searchExample: "Léa, 42, novembre…",
  /** The pocket's pages (activity.md § Pocket). */
  spentThisMonth: "Dépensé au fil du mois",
  flows: "Entrées et sorties",
  /** The pocket's close button in a line's state. */
  showAll: "Tout afficher",
  /** _Garder les deux_'s snackbar. */
  keptBoth: "Les deux sont gardés",
  // § Errors
  sectionFailed: "Impossible de charger cette partie.",
  /** The transaction editor (activite lock, phone 2; 09-content § Field labels). */
  editor: {
    amount: "Montant en euros",
    name: "Nom",
    optional: "Facultatif",
    date: "Date",
    account: "Compte",
    from: "Depuis",
    tag: "Étiquette",
    noTag: "Aucune",
    countsFor: "Compte pour",
    paidWith: "Payée avec",
    theAccount: "Le compte",
    type: "Type",
    emoji: "Émoji",
    noEmoji: "Aucun",
    note: "Note",
    newTag: "Nouvelle étiquette",
    done: "Terminé",
    save: "Enregistrer",
    cancel: "Annuler",
    wouldMiss: "Il manquerait",
    leftToSpend: "Reste à dépenser",
    transferNote: "D’un compte à l’autre, ce n’est pas une dépense.",
    whichLine: `Hors plan. Dans quelle ligne la ranger${NARROW_NBSP}?`,
    repeatToday: "Refaire aujourd’hui",
    split: "Séparer une partie",
    saved: "Modification enregistrée",
    unplannedExpense: "Dépense hors plan",
    /** _… il reste 17,60 € sur 25 €_, _… 3 € de trop sur 25 €_. */
    remains: "il reste ",
    tooMuch: " de trop",
    on: " sur ",
  },
} as const;

/** _Coiffeur : _, before the line's remainder (activite `index.html:438`). */
export const lineLead = (name: string) => `${name}${NBSP}: `;

/** _Novembre est clôturé. Une différence comptera en décembre._ */
export const closedMonthNote = (month: string, current: string) =>
  `${month} est clôturé. Une différence comptera en ${current}.`;

/** The snackbar after _Refaire aujourd’hui_: _Courses, 23,50 € aujourd’hui_. */
export const repeatedToday = (title: string, amount: string) =>
  `${title}, ${amount} aujourd’hui`;

/** After _Séparer une partie_: _12 € dans Courses_, _12 € hors plan_. */
export const splitDone = (amount: string, line: string | null) =>
  line ? `${amount} dans ${line}` : `${amount} hors plan`;

/** After a line change: _Dépense rangée dans Courses_. */
export const filedIn = (line: string) => `Dépense rangée dans ${line}`;

/** The split sheet's helper: _11,50 € restent dans Courses_. */
export const staysIn = (amount: string, line: string) =>
  `${amount} restent dans ${line}`;

/** The split sheet's helper before a valid amount: _Sur 23,50 €_, _Moins de 23,50 €_. */
export const splitOf = (amount: string, over: boolean) =>
  `${over ? "Moins de" : "Sur"} ${amount}`;

/** _Aucune opération pour « vétérinaire »_ (09-content § Empty states). */
export const noResultsFor = (query: string) =>
  `Aucune opération pour «${NARROW_NBSP}${query}${NARROW_NBSP}»`;

/** _Voir le plan de janvier_, _Voir le plan d’avril_ (09-content § Buttons and actions). */
export const seePlanOf = (month: string) =>
  /^[aeiouyéèêàâîôû]/i.test(month)
    ? `Voir le plan d’${month}`
    : `Voir le plan de ${month}`;

/** _12 opérations_, _1 opération_ (09-content § Controls: search result count). */
export const operationsCount = (n: number) => `${n} ${plural(n, "opération")}`;

/**
 * _12 opérations, 486,30 € au total_ / _… de dépenses_ (09-content § Search,
 * Results summary); income only: _2 opérations, +2 580,00 € au total_.
 */
export function summaryText(s: {
  count: number;
  amount: Cents;
  form: "total" | "spending" | "income" | "transfers";
}): string {
  const amount =
    s.form === "income"
      ? formatMoney(s.amount, { sign: "ledger", centsMode: "always" })
      : formatMoney(s.amount, { centsMode: "always" });
  const tail = s.form === "spending" ? "de dépenses" : "au total";
  return `${operationsCount(s.count)}, ${amount} ${tail}`;
}

/** A bar's part, spoken: _Courses, 45 euros 20, 12 %_, _… moins de 1 %_. */
export const segmentSpoken = (name: string, money: string, share: number) =>
  `${name}, ${money}, ${share < 0.005 ? "moins de 1" : Math.round(share * 100)} %`;
