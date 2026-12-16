import type { Id } from "../domain/primitives";
import { accountsLeft } from "../engine/account-left";
import { type AccountPath, accountPath } from "../engine/account-path";
import type { MonthInput } from "../engine/types";
import type { AccountsBundle } from "./accounts";
import { monthRowsOf } from "./services";

/** Use the same accounts and month rows as Home, including the account's
 * own month. A sheet still needs the full allocation of shared bill cover,
 * even when it reads just one of the resulting paths. */
export function comptesPaths(input: MonthInput, b: AccountsBundle, only?: Id) {
  const { today, defaultAccountId } = b;
  const active = b.accounts.filter((a) => !a.archivedAt);
  const left = accountsLeft(input, active, defaultAccountId, {
    today,
    ...monthRowsOf(input, today),
  });
  const paths = new Map<Id, AccountPath>();
  for (const id of left.keys()) {
    if (only === undefined || id === only)
      paths.set(id, accountPath({ input, today, left }, id));
  }
  return paths;
}
