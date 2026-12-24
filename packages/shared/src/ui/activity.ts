// Activité's words both apps show (RC14, RA-06, WT10), in the locked
// prototype's wording (docs/design/prototypes/activite/app.js).
import type { Transaction } from "../domain/transactions";
import { parisDayOf } from "../engine/paris-day";
import { formatDayMonth } from "../format/dates";
import { NARROW_NBSP } from "../format/money";
import { frenchClock, parisTime } from "../format/time";

export const ACTIVITY_COPY = {
  /** The slip and sheet for two entries that look the same (activite `index.html:514`). */
  duplicate: {
    title: `Noté deux fois${NARROW_NBSP}?`,
    see: "Voir",
    /** The primary button. */
    removeSecond: "Supprimer le deuxième",
    keepBoth: "Garder les deux",
  },
  /** _Où va l’argent_ with nothing spent yet. */
  breakdownEmpty: "Les lignes apparaîtront avec ta première dépense.",
} as const;

/** A row of the duplicate sheet, under the name: _à 09:40, sur le téléphone_. */
export function duplicateMeta(createdAt: string, device: string): string {
  return `à ${frenchClock(parisTime(createdAt))}, sur ${device}`;
}

/**
 * The same for either pair: a purchase by the time it was noted, a bill
 * confirmed twice by what may tell the two apart, _10 nov., Compte courant,
 * sur le téléphone_.
 */
export function duplicateRowMeta(
  tx: Pick<Transaction, "source" | "createdAt" | "date">,
  device: string,
  account: string | undefined,
): string {
  if (tx.source !== "due") return duplicateMeta(tx.createdAt, device);
  return [formatDayMonth(tx.date), account, `sur ${device}`]
    .filter(Boolean)
    .join(", ");
}

/**
 * _Ajoutée le 8 déc. à 21:14_ (Paris time), _Notée toute seule le 5 déc._ for
 * an entry Pocket logged itself (the lock's words).
 */
export function addedText(
  tx: Pick<Transaction, "source" | "createdAt">,
): string {
  const day = formatDayMonth(parisDayOf(tx.createdAt));
  return tx.source === "automatic"
    ? `Notée toute seule le ${day}`
    : `Ajoutée le ${day} à ${frenchClock(parisTime(tx.createdAt))}`;
}
