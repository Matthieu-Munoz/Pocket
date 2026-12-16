// Home's words that @pocket/shared doesn't hold yet (docs/design/09-content.md
// § Home). They move to `OBJECTS_COPY` and its views with Android's, at the
// merge: nothing else in this folder writes French or formats an amount.
import {
  type AccountKind,
  type Cents,
  type DueItem,
  formatMoney,
  type MonthKey,
  monthName,
  parseMonthKey,
  withDe,
} from "@pocket/shared";

export const HOME_SHEETS = {
  /** The bill sheet's one row: what is already right most of the time. */
  dateAndAccount: "Date et compte",
  newLine: "Nouvelle ligne",
} as const;

/** The title of what _Valider_ opens. */
export const realAmountTitle = (kind: DueItem["kind"]): string =>
  kind === "income"
    ? "Montant reçu"
    : kind === "savings"
      ? "Montant versé"
      : "Montant de la facture";

/** _3,20 € de plus que prévu_; nothing while the amount is the plan's. */
export function againstPlan(amount: Cents | null, planned: Cents): string {
  if (amount === null || amount <= 0 || amount === planned) return "";
  const more = amount > planned;
  return `${formatMoney((more ? amount - planned : planned - amount) as Cents)} de ${more ? "plus" : "moins"} que prévu`;
}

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

/** _Ajouté au plan_, _Ajouté au plan de janvier_. */
export function addedToPlanMessage(month: MonthKey, current: MonthKey): string {
  if (month === current) return "Ajouté au plan";
  return `Ajouté au plan ${withDe(monthName(parseMonthKey(month)[1], "long"))}`;
}

/** _120 € hors plan_: _C’est déjà acheté_. */
export const boughtMessage = (amount: Cents): string =>
  `${formatMoney(amount)} hors plan`;
