// What both apps say of a first month started from today's balances (owner
// round 4, design §1.3 to §1.5): the step's and the offer's copy, the labels
// that name the start day, and when the restart is offered. Every string comes
// from docs/design/09-content.md § Starting from today's balances. Pure.
import { canRestart } from "../commands/first-month";
import { ledgerRules } from "../commands/late-changes";
import {
  type IsoDate,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import {
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { firstMonthOf } from "../engine/first-month";
import { monthName } from "../format/dates";
import { NARROW_NBSP, NBSP } from "../format/money";
import type { LocalState } from "../local/types";

/** _15 décembre_, _1er janvier_. */
function dayWords(date: IsoDate): string {
  const [, month, day] = parseIsoDate(date);
  return `${day === 1 ? "1er" : day} ${monthName(month, "long")}`;
}

const monthWords = (month: MonthKey) =>
  monthName(parseMonthKey(month)[1], "long");

/** The last step of setup, the restart that opens it, and the first month's screens. */
export const FIRST_MONTH_COPY = {
  title: "Ce qui reste à venir ce mois-ci",
  help: "Décoche ce qui est déjà passé sur ton compte.",
  /** In place of the help, with no line to come. */
  nothingLeft: "Rien d’autre n’est prévu ce mois-ci.",
  balances: "Sur tes comptes aujourd’hui",
  /** A balance's edit, its accessible name. */
  editBalance: (account: string) => `Modifier le solde de ${account}`,
  /** Under a line due today, unticked. */
  dueToday: "Coche-le s’il n’est pas encore passé.",
  /** A line's amount, its edit's accessible name. */
  editAmount: (line: string) => `Modifier le montant de ${line}`,
  /** The amount's sheet. */
  amountTitle: (line: string) => `${line}, ce mois-ci`,
  /** _Déjà reçu pour janvier ?_: the month's last five days. */
  early: (month: MonthKey) =>
    `Déjà reçu pour ${monthWords(month)}${NARROW_NBSP}?`,
  /** _Déjà compté en janvier_: a restart only. */
  alreadyCounted: (month: MonthKey) => `Déjà compté en ${monthWords(month)}`,
  /** The pinned figure. */
  left: "Reste à dépenser aujourd’hui",
  begin: "Commencer",
  /** Home's offer (icon `event_repeat`). */
  offerTitle: `Repartir de tes soldes d’aujourd’hui${NARROW_NBSP}?`,
  offerText:
    "Ton mois part de ce que tu as sur tes comptes. Ton plan et tes opérations restent.",
  offerAccept: "Repartir",
  offerLater: "Plus tard",
  /** Réglages' row. */
  settingsTitle: "Repartir de tes soldes d’aujourd’hui",
  settingsUntil: (until: IsoDate) => `Possible jusqu’au ${dayWords(until)}`,
  /** The step's button, opened for a restart. */
  restart: "Repartir d’aujourd’hui",
  /** The snackbar after it, with `undo`. */
  restarted: "Ton mois part d’aujourd’hui",
  undo: "Annuler",
  /** An ignored line on Plan, in pencil (`ignoredLines`). */
  ignored: "avant Pocket",
} as const;

/** _Sur tes comptes au 15 décembre_: the first row of the hero's details, of Plan and of the close. */
export function openingLabel(day: IsoDate): string {
  return `Sur tes comptes au ${dayWords(day)}`;
}

/**
 * The opening's label from the rules the figures came from. Without them the
 * day isn't known: it is left out.
 */
export function openingLabelOf(rules: MonthStartRule[] | undefined): string {
  const first = rules && firstMonthOf(rules);
  return first ? openingLabel(first.start.day) : "Sur tes comptes";
}

/** _depuis le 15 décembre_: the first month named as partial. */
export function sinceLabel(day: IsoDate): string {
  return `depuis le ${dayWords(day)}`;
}

/** `sinceLabel` for the month the start is in; null for any other, or with no start. */
export function sinceMonth(
  month: MonthKey,
  rules: MonthStartRule[],
): string | null {
  const first = firstMonthOf(rules);
  return first?.month === month ? sinceLabel(first.start.day) : null;
}

/** What Add and the edit form say of a date before the start; null from the start on. */
export function beforeStartNote(
  date: IsoDate,
  rules: MonthStartRule[],
): string | null {
  const day = firstMonthOf(rules)?.start.day;
  if (day === undefined || date >= day) return null;
  return `Avant le ${dayWords(day)}, c’est déjà dans tes soldes${NBSP}: ni ton reste à dépenser ni tes comptes ne changent.`;
}

/**
 * Where the restart is offered (`canRestart`): on Home until _Plus tard_
 * (`dismissed`, which each app keeps), in Réglages until the first month's
 * last day.
 */
export function restartOffer(
  state: LocalState,
  today: IsoDate,
  dismissed: boolean,
): { home: boolean; settings: { until: IsoDate } | null } {
  if (!canRestart(state, today)) return { home: false, settings: null };
  const rules = ledgerRules(state);
  const until = budgetMonthRange(budgetMonthOf(today, rules), rules).end;
  return { home: !dismissed, settings: { until } };
}
