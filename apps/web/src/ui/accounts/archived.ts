// _Comptes archivés_ with archived pots (phase 6 plan, open question 1;
// accounts.md § States, Archived account): what the list holds.
import type { AccountWithBalance, PotWithBalance } from "@pocket/shared";
import type { AccountsData } from "./accounts-view";

export type ArchivedEntry = {
  account: AccountWithBalance;
  /** The account itself is archived (its row gets _Désarchiver_). */
  archived: boolean;
  /**
   * Its archived pots, nested under it (the audit's A1: pots under their
   * account). While the account is archived they can't come back (the
   * server answers 409): the account comes back first.
   */
  pots: PotWithBalance[];
};

/**
 * Every archived account, and every account with an archived pot, in list
 * order; empty when nothing is archived (the overflow then hides the entry).
 */
export function archivedList(
  data: Pick<AccountsData, "accounts" | "pots">,
): ArchivedEntry[] {
  return data.accounts.flatMap((account) => {
    const pots = data.pots.filter(
      (p) => p.accountId === account.id && p.archivedAt !== null,
    );
    const archived = account.archivedAt !== null;
    return archived || pots.length > 0 ? [{ account, archived, pots }] : [];
  });
}
