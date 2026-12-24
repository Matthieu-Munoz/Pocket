// A purchase with no date (_Sans date fixe_, `isUndated`): its words, and
// where it can be moved. Once for both apps (09-content § Sans date fixe).
import type { ClosePreview } from "../api/close";
import type { DueItem } from "../api/months";
import { isUndated, type Line } from "../domain/lines";
import {
  type Cents,
  diffDays,
  type Id,
  type IsoDate,
  type MonthKey,
  parseMonthKey,
} from "../domain/primitives";
import { ownRange } from "../engine/account-months";
import { addMonths } from "../engine/calendar";
import { lineProgress } from "../engine/month";
import { plannedIn } from "../engine/schedule";
import type { LineProgress, MonthInput, PlanContext } from "../engine/types";
import { monthName } from "../format/dates";
import { formatMoney, NBSP } from "../format/money";

/** _en janvier_: where a day would be. */
export const inMonth = (month: MonthKey) =>
  `en ${monthName(parseMonthKey(month)[1], "long")}`;

export const UNDATED_COPY = {
  /** After a planned amount or a line's name: there is no day to say. */
  hint: "sans date fixe",
  /** Over a new one. */
  newTitle: "Nouvelle dépense sans date fixe",
  /** Its name's example. */
  example: "Coiffeur",
  /** The same place, once the purchase is made. */
  made: "fait",
  notYet: "Pas encore fait",
  /** A month that is over. */
  never: "Pas fait",
  done: "C’est fait",
  /** Opens Add on the line, its amount filled in. */
  note: "Noter l’achat",
  /** The same on a slip, where the title names it. */
  noteShort: "Noter",
  /** _Déplacer en janvier_. */
  move: (to: MonthKey) => `Déplacer ${inMonth(to)}`,
  /** The snackbar, with _Annuler_: _Déplacé en janvier_. */
  moved: (to: MonthKey) => `Déplacé ${inMonth(to)}`,
  skip: "Pas ce mois-ci",
  /** The snackbar, with _Annuler_. */
  skipped: "Retiré de ce mois-ci",
  later: "Plus tard",
  /** _25 € prévus en décembre_. */
  planned: (amount: Cents, month: MonthKey) =>
    `${formatMoney(amount)} prévus ${inMonth(month)}`,
  /** Clôture: _25 € prévus, pas encore fait_. */
  undone: (amount: Cents) => `${formatMoney(amount)} prévus, pas encore fait`,
  /** Among Add's dates, where a day to come can't be chosen. */
  planAhead: "Pas encore acheté, à prévoir…",
  /** The snackbar once its purchase is noted: _Coiffeur : c’est fait, 22 €_. */
  noted: (name: string, amount: Cents) =>
    `${name}${NBSP}: c’est fait, ${formatMoney(amount)}`,
} as const;

/** Home asks about it for the last days of its month, today included. */
export const UNDATED_ASK_DAYS = 5;

/**
 * The month _Déplacer_ takes the purchase to: the next one. Null when the line
 * isn't one, or when it is already planned there (every month): moving would
 * then be _Pas ce mois-ci_.
 */
export function postponeTo(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): MonthKey | null {
  if (!isUndated(line) || line.archivedAt !== null) return null;
  const next = addMonths(month, 1);
  return line.frequency !== "once" && plannedIn(line, next, ctx) ? null : next;
}

/** A purchase with no date, planned in the month and not made yet. */
export type UndatedWaiting = {
  lineId: Id;
  month: MonthKey;
  planned: Cents;
  /** _Déplacer_: null when there is only _Pas ce mois-ci_. */
  moveTo: MonthKey | null;
};

/** Those of `progress` still to make, in its order. */
export function undatedWaiting(
  input: MonthInput,
  progress: readonly LineProgress[],
): UndatedWaiting[] {
  return progress.flatMap(({ lineId, month, planned, done }) => {
    const line = input.lines.find((l) => l.id === lineId);
    return line && line.archivedAt === null && done === false && planned > 0
      ? [{ lineId, month, planned, moveTo: postponeTo(line, month, input) }]
      : [];
  });
}

/** Those Home asks about today: their month ends within `UNDATED_ASK_DAYS`. */
export function undatedAsked(
  input: MonthInput,
  progress: readonly LineProgress[],
  today: IsoDate,
): UndatedWaiting[] {
  return undatedWaiting(input, progress).filter(({ lineId, month }) => {
    const line = input.lines.find((l) => l.id === lineId);
    if (!line) return false;
    const { start, end } = ownRange(line, month, input);
    return (
      today >= start && today <= end && diffDays(today, end) < UNDATED_ASK_DAYS
    );
  });
}

/**
 * Clôture: each purchase with no date the month leaves undone, with where it
 * can go. `input` is the month's.
 */
export function undoneAtClose(
  input: MonthInput,
  preview: Pick<ClosePreview, "month" | "undone">,
): UndatedWaiting[] {
  return (preview.undone ?? []).flatMap(({ lineId, planned }) => {
    const line = input.lines.find((l) => l.id === lineId);
    const { month } = preview;
    return line
      ? [{ lineId, month, planned, moveTo: postponeTo(line, month, input) }]
      : [];
  });
}

/**
 * What Clôture still waits for an answer on, at its planned amount: the due
 * items, then the purchases with no date. The preview counts them all 0.
 */
export function closePending(
  preview: Pick<ClosePreview, "unresolved" | "undone">,
): Pick<DueItem, "lineId" | "kind" | "planned">[] {
  return [
    ...preview.unresolved,
    ...(preview.undone ?? []).map((u) => ({ ...u, kind: "spending" as const })),
  ];
}

/** Whether the line's purchase is made in the month; null for any other line. */
export function madeIn(
  input: MonthInput,
  line: Line,
  today: IsoDate,
): boolean | null {
  if (!isUndated(line)) return null;
  return (
    lineProgress(input, today).find((p) => p.lineId === line.id)?.done ?? null
  );
}
