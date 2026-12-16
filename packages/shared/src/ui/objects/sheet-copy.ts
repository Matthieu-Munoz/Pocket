// The words of Home's sheets and of what they save (docs/design/09-content.md
// § Home, Sheets and Snackbars), for both apps.
import type { AccountKind } from "../../domain/accounts";
import type { LineKind } from "../../domain/lines";
import type { Cents, IsoDate, MonthKey } from "../../domain/primitives";
import { formatDayMonth } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import { withDe } from "../schedule";
import { monthWord } from "./words";

/** The title of what _Valider_ opens: what the money is. */
export function realAmountTitle(kind: LineKind): string {
  if (kind === "income") return "Montant reçu";
  if (kind === "savings") return "Montant versé";
  return "Montant de la facture";
}

/** _3,20 € de plus que prévu_; null while the amount is the plan's, or none. */
export function againstPlan(
  amount: Cents | null,
  planned: Cents,
): { text: string; spoken: string } | null {
  if (amount === null || amount <= 0 || amount === planned) return null;
  const gap = Math.abs(amount - planned);
  const words = `de ${amount > planned ? "plus" : "moins"} que prévu`;
  return {
    text: `${formatMoney(gap)} ${words}`,
    spoken: `${spokenMoney(gap)} ${words}`,
  };
}

/** _10 déc. · Compte courant_. */
export const dateAndAccount = (date: IsoDate, account: string | null) =>
  [formatDayMonth(date), account].filter(Boolean).join(" · ");

/**
 * _180 € sur ton compte courant_ (another kind of account by its name); into a
 * pot, _126,40 € dans la poche Voyage_.
 */
export function transferDoneMessage(
  amount: Cents,
  to:
    | { pot: string }
    | { account: { name: string; kind: AccountKind } | undefined },
): string {
  const where =
    "pot" in to
      ? `dans la poche ${to.pot}`
      : !to.account || to.account.kind === "current"
        ? "sur ton compte courant"
        : `sur ${to.account.name}`;
  return `${formatMoney(amount)} ${where}`;
}

/** _Ajouté au plan_, _Ajouté au plan de janvier_: the month it was saved for. */
export const addedToPlanMessage = (month: MonthKey, current: MonthKey) =>
  month === current
    ? "Ajouté au plan"
    : `Ajouté au plan ${withDe(monthWord(month))}`;

/** _120 € hors plan_: _C’est déjà acheté_. */
export const boughtMessage = (amount: Cents) =>
  `${formatMoney(amount)} hors plan`;
