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
  previousMonth: "Mois précédent",
  nextMonth: "Mois suivant",
  thisMonth: "Ce mois-ci",
  // § Offline and sync: feature needs connection (Android)
  onlineOnly: "Disponible en ligne",
} as const;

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
