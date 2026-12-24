// What the close says when the month changed while it was being sent
// (09-content § Month close; month-close.md § Changed before the close).

import { CONFLICT_MESSAGES } from "../api/errors";
import { type Id, parseIsoDate } from "../domain/primitives";
import type { CloseChange, CloseTotal } from "../engine/close-changes";
import { monthName } from "../format/dates";
import { formatMoney, NBSP } from "../format/money";
import { dayOrdinal } from "../format/words";
import { CLOTURE_COPY } from "./close-copy";

/** `month.close` was refused because the month changed since the review. */
export function isChangedClose(failure: unknown): boolean {
  return (
    failure instanceof Error &&
    failure.message === CONFLICT_MESSAGES.changedClose
  );
}

/** Beyond these, _Et 2 autres changements_. */
const SHOWN = 3;

const TOTALS: Record<CloseTotal, (next: string) => string> = {
  income: () => CLOTURE_COPY.incomeRow,
  carriedIn: () => "Reporté du mois d’avant",
  fixed: () => CLOTURE_COPY.split.fixed,
  unplanned: () => CLOTURE_COPY.split.unplanned,
  carriedOut: (next) => CLOTURE_COPY.carriedTo(next),
  sent: () => "Déjà mis de côté",
  leftover: () => "Reste du mois",
};

/**
 * One line per change, the bills and purchases to answer first:
 * _Électricité : à confirmer_, _Courses : 153,30 € au lieu de 141,30 €_.
 * `next` is the month after the one closed (_décembre_).
 */
export function closeChangeTexts(
  changes: readonly CloseChange[],
  nameOf: (lineId: Id) => string,
  next: string,
): string[] {
  const texts = changes.map((change) => {
    const name =
      change.kind === "total" ? TOTALS[change.of](next) : nameOf(change.lineId);
    return `${name}${NBSP}: ${wordsOf(change)}`;
  });
  if (texts.length <= SHOWN + 1) return texts;
  return [
    ...texts.slice(0, SHOWN),
    `Et ${texts.length - SHOWN} autres changements`,
  ];
}

function wordsOf(change: CloseChange): string {
  switch (change.kind) {
    case "waits":
      return CLOTURE_COPY.toConfirm;
    case "answered":
      return change.actual === 0
        ? "plus à confirmer"
        : `${formatMoney(change.actual)} confirmés`;
    case "date": {
      const [, month, day] = parseIsoDate(change.dueDate);
      return `prévue le ${dayOrdinal(day)} ${monthName(month, "long")}`;
    }
    case "planned":
      return `${formatMoney(change.to)} prévus au lieu de ${formatMoney(change.from)}`;
    case "actual":
    case "total":
      return change.from === change.to
        ? "dans une autre poche"
        : `${formatMoney(change.to)} au lieu de ${formatMoney(change.from)}`;
  }
}
