// _Type_ in an account's form: the four everyday kinds and savings. A loan
// keeps its own, and nothing becomes one. The same refusal as `account.patch`,
// said on the field before the save.
import { CONFLICT_MESSAGES } from "../../api/errors";
import type { AccountKind } from "../../domain/accounts";
import type { Id } from "../../domain/primitives";
import { ACCOUNT_KIND_LABELS } from "../accounts";

export const EDITABLE_KINDS = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
] as const satisfies readonly AccountKind[];

export const accountKindOptions = EDITABLE_KINDS.map((value) => ({
  value,
  label: ACCOUNT_KIND_LABELS[value],
}));

/** `pots`: every stored pot, archived ones too, which hold the kind as well. */
export function accountKindProblem(
  account: { id: Id; kind: AccountKind },
  kind: AccountKind,
  pots: readonly { accountId: Id }[],
): string | null {
  return account.kind === "savings" &&
    kind !== "savings" &&
    pots.some((p) => p.accountId === account.id)
    ? CONFLICT_MESSAGES.potNeedsSavingsAccount
    : null;
}
