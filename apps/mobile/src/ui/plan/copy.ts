// Plan copy, word for word from docs/design/09-content.md and
// docs/design/screens/plan.md § Copy (never invent a string: add it there
// first). Bracketed parts of the doc are the functions' arguments.
import { type Cents, type Frequency, formatMoney } from "@pocket/shared";

export const PLAN_COPY = {
  // 09-content § Glossary, Fréquence options
  frequency: {
    monthly: "Tous les mois",
    weekly: "Chaque semaine",
    every2: "Tous les 2 mois",
    every3: "Tous les 3 mois",
    every6: "Tous les 6 mois",
    yearly: "Tous les ans",
    once: "Une seule fois",
  } satisfies Record<Frequency, string>,
  // pocket-components § Schedule summary, segment 3 and 4 (lowercase in the sentence)
  day: { bill: "prélevé le", income: "reçu le", savings: "versé le" },
  firstDay: "1er",
  automatic: "automatique",
  toConfirm: "à valider",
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
  current: "en cours",
} as const;

const VOWEL = /^[aeiouyàâéèêëîïôûù]/i;

/**
 * _de mars_, _d’avril_: French elides _de_ before a vowel. 09-content's
 * templates are written with consonant-initial months; avril, août and
 * octobre need the elision (same rule as web's schedule summary).
 */
export function de(word: string): string {
  return VOWEL.test(word) ? `d’${word}` : `de ${word}`;
}

/** _à partir de mars_, _jusqu’à mars 2028_, _de novembre 2026 à février 2027_ (09-content § Schedules). */
export const bounds = {
  from: (month: string) => `à partir ${de(month)}`,
  until: (month: string) => `jusqu’à ${month}`,
  range: (from: string, to: string) => `${de(from)} à ${to}`,
};

/** _en juillet_, _en janvier, avril, juillet et octobre_ (09-content § Schedules). */
export function inMonths(names: string[]): string {
  if (names.length <= 1) return `en ${names[0] ?? ""}`;
  return `en ${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;
}

/** _35 € par semaine_ (09-content § Pots, accounts…: weekly line meta in Plan). */
export const perWeek = (cents: Cents) => `${formatMoney(cents)} par semaine`;

/** _[montant] d’habitude_ (plan.md § Copy). */
export const usual = (cents: Cents) => `${formatMoney(cents)} d’habitude`;

/** _Le plan dépasse les revenus de {montant}._ (09-content § Months, sync…). */
export const overIncome = (cents: Cents) =>
  `Le plan dépasse les revenus de ${formatMoney(cents)}.`;

/** _Plan de décembre_, _Plan d’avril_ (plan.md § Copy, the summary region). */
export const planOf = (month: string) => `Plan ${de(month)}`;
