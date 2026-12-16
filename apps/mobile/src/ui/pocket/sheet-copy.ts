// The words of Home's sheets that `@pocket/shared` doesn't have yet
// (09-content § Home, Sheets and Snackbars).
import {
  type Cents,
  formatDayMonth,
  formatMoney,
  type IsoDate,
  type LineKind,
  type MonthKey,
  monthName,
  parseMonthKey,
  spokenMoney,
  withDe,
} from "@pocket/shared";

/** The _Valider_ sheet's title: what the money is. */
export function validateTitle(kind: LineKind): string {
  if (kind === "income") return "Montant reçu";
  if (kind === "savings") return "Montant versé";
  return "Montant de la facture";
}

/** _3,20 € de plus que prévu_; null when it is what was planned. */
export function gapText(
  amount: Cents | null,
  planned: Cents,
): { text: string; spoken: string } | null {
  if (amount === null || amount === planned) return null;
  const words = amount > planned ? "de plus que prévu" : "de moins que prévu";
  const gap = Math.abs(amount - planned);
  return {
    text: `${formatMoney(gap)} ${words}`,
    spoken: `${spokenMoney(gap)} ${words}`,
  };
}

export const DATE_AND_ACCOUNT = "Date et compte";

/** _10 déc. · Compte courant_. */
export const dateAndAccount = (date: IsoDate, account: string | null) =>
  [formatDayMonth(date), account].filter(Boolean).join(" · ");

/** _550 € hors plan_: a purchase already made, logged with no line. */
export const boughtMessage = (amount: Cents) =>
  `${formatMoney(amount)} hors plan`;

/** _Ajouté au plan_, _Ajouté au plan de janvier_ for another month. */
export function addedToPlanMessage(month: MonthKey, current: MonthKey): string {
  if (month === current) return "Ajouté au plan";
  const [, m] = parseMonthKey(month);
  return `Ajouté au plan ${withDe(monthName(m, "long"))}`;
}

/** _180 € sur ton compte courant_: money taken back from a pot. */
export const takenBackMessage = (amount: Cents) =>
  `${formatMoney(amount)} sur ton compte courant`;
