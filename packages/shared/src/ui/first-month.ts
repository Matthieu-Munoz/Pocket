// What both apps say of a first month started from today's balances (owner
// round 4, design §1.3 to §1.5): the step's and the offer's copy, the labels
// that name the start day, and when the restart is offered. Every string comes
// from docs/design/09-content.md § Starting from today's balances. Pure.
import { canRestart } from "../commands/first-month";
import { ledgerRules } from "../commands/late-changes";
import { isLate } from "../commands/transactions";
import type { Line } from "../domain/lines";
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { RowContext } from "../engine/account-months";
import {
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { firstMonthOf, linesPaidIn, withPaid } from "../engine/first-month";
import { plannedIn } from "../engine/schedule";
import { monthName } from "../format/dates";
import { NARROW_NBSP, NBSP } from "../format/money";
import { dayOrdinal } from "../format/words";
import type { LocalState } from "../local/types";
import { withDe } from "./schedule";

/** _15 décembre_, _1er janvier_. */
function dayWords(date: IsoDate): string {
  const [, month, day] = parseIsoDate(date);
  return `${dayOrdinal(day)} ${monthName(month, "long")}`;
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
  editBalance: (account: string) => `Modifier le solde ${withDe(account)}`,
  /** Under a line due today, unticked. */
  dueToday: "Coche-le s’il n’est pas encore passé.",
  /** A line's amount, its edit's accessible name. */
  editAmount: (line: string) => `Modifier le montant ${withDe(line)}`,
  /** The amount's sheet. */
  amountTitle: (line: string) => `${line}, ce mois-ci`,
  /** _Déjà reçu pour janvier ?_: the month's last five days. */
  early: (month: MonthKey) =>
    `Déjà reçu pour ${monthWords(month)}${NARROW_NBSP}?`,
  /** _Déjà compté en janvier_: a restart only. */
  alreadyCounted: (month: MonthKey) => `Déjà compté en ${monthWords(month)}`,
  /** The pinned figure. */
  left: "Reste à dépenser aujourd’hui",
  /** Its label below zero, with no minus sign. */
  short: "Il manque",
  /** The last row: what the spending lines still plan. */
  stillPlanned: "Dépenses au fil du mois, encore prévues",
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

/** A dated line whose payment of the month is settled, by its kind. */
const NO_LONGER: Record<Line["kind"], string> = {
  bill: "n’est plus à payer",
  income: "n’est plus à recevoir",
  savings: "n’est plus à verser",
  // Never settled by one row (`withPaid`).
  spending: "n’est plus à payer",
};

/** The row Add would save, as the note reads it; `countsFor` is resolved. */
export type NotedRow = Pick<Transaction, "date" | "lineId"> & {
  countsFor: MonthKey;
};

/**
 * What Add and the edit form say of a date before the start: the balances
 * hold it already. On a dated line still to come it settles that payment
 * (`withPaid`), whatever its amount, so left to spend moves and the note says
 * the line is no longer expected. Null from the start on, and for a `stored`
 * row whose date no longer decides (`isLate`). `ctx.transactions` are every
 * row, the stored one included.
 */
export function beforeStartNote(
  row: NotedRow,
  stored: Transaction | null,
  ctx: RowContext & { transactions: Transaction[] },
): string | null {
  const first = firstMonthOf(ctx.rules);
  if (!first || isLate(row.date, stored, ctx) !== true) return null;
  const line = settledBy(row, stored, ctx);
  const what = line
    ? `tes comptes ne changent pas, et ${line.name} ${NO_LONGER[line.kind]} en ${monthWords(row.countsFor)}`
    : "ni ton reste à dépenser ni tes comptes ne changent";
  return `Avant le ${dayWords(first.start.day)}, c’est déjà dans tes soldes${NBSP}: ${what}.`;
}

/** The line whose payment is to come without the row dated before the start, and no longer with it. */
function settledBy(
  row: NotedRow,
  stored: Transaction | null,
  ctx: RowContext & { transactions: Transaction[] },
): Line | null {
  const line = ctx.lines.find((l) => l.id === row.lineId);
  if (!line) return null;
  const month = row.countsFor;
  const others = ctx.transactions.filter((tx) => tx.id !== stored?.id);
  // Paid since the start: nothing was to come.
  if (linesPaidIn(month, { ...ctx, transactions: others }).has(line.id)) {
    return null;
  }
  const toCome = (rows: Parameters<typeof withPaid>[0]) =>
    plannedIn(line, month, { ...ctx, rules: withPaid(rows, ctx) });
  const saved = {
    id: stored?.id ?? ("" as Id),
    createdAt: stored?.createdAt ?? "",
    source: stored?.source ?? ("manual" as const),
    occurrenceMonth: stored?.occurrenceMonth ?? null,
    // Its month is given: the account plays no part.
    accountId: stored?.accountId ?? ("" as Id),
    deletedAt: null,
    ...row,
  };
  return toCome(others) && !toCome([...others, saved]) ? line : null;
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

/** The step's pinned figure as Home says it: below zero, _Il manque_ and a positive amount. */
export const beginStrip = (left: Cents): { label: string; amount: Cents } =>
  left < 0
    ? { label: FIRST_MONTH_COPY.short, amount: -left }
    : { label: FIRST_MONTH_COPY.left, amount: left };
