// Activity copy, word for word from docs/design/09-content.md and
// docs/design/screens/activity.md § Copy (never invent a string: add it
// there first). French typography: U+00A0 before `:`, U+202F before `?` and
// inside « ». Bracketed parts of the doc are the functions' arguments.
import { type Cents, formatMoney, NARROW_NBSP, NBSP } from "@pocket/shared";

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
  periodChip: "Période",
  lineChip: "Ligne",
  tagChip: "Étiquette",
  accountChip: "Compte",
  typeChip: "Type",
  /** 09-content § Forms and dialogs: Multi-select apply. */
  apply: "Appliquer",
  thisMonth: "Ce mois-ci",
  lastMonth: "Mois dernier",
  thisYear: "Cette année",
  allTime: "Tout",
  offlineSearch: `Pas de connexion${NBSP}: recherche sur les 13 derniers mois.`,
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
  // § Errors
  sectionFailed: "Impossible de charger cette partie.",
} as const;

/** _Aucune opération pour « vétérinaire »_ (09-content § Empty states). */
export const noResultsFor = (query: string) =>
  `Aucune opération pour «${NARROW_NBSP}${query}${NARROW_NBSP}»`;

/** _Voir le plan de janvier_, _Voir le plan d’avril_ (09-content § Buttons and actions). */
export const seePlanOf = (month: string) =>
  /^[aeiouyéèêàâîôû]/i.test(month)
    ? `Voir le plan d’${month}`
    : `Voir le plan de ${month}`;

/** _[Filtre] : [valeur]_ (09-content § Field labels and options). */
export const chipValue = (filter: string, value: string) =>
  `${filter}${NBSP}: ${value}`;

/** _12 opérations_, _1 opération_ (09-content § Controls: search result count). */
export const operationsCount = (n: number) =>
  n === 1 ? "1 opération" : `${n} opérations`;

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
