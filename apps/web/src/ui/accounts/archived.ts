// _Comptes archivés_ with archived pots (phase 6 plan, open question 1;
// accounts.md § States, Archived account): what the list holds.
import type { AccountWithBalance, Id, PotWithBalance } from "@pocket/shared";
import type { AccountsData } from "./accounts-view";

export type ArchivedEntry = {
  account: AccountWithBalance;
  /** The account itself is archived (its row gets _Désarchiver_). */
  archived: boolean;
  /**
   * Its archived pots, nested under it (the audit's A1: pots under their
   * account). One of an archived account brings the account back first.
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

/** What _Désarchiver_ brings back, in its order (AC-82). */
export function restoreSteps(
  kind: "account" | "pot",
  id: Id,
  account: Pick<AccountWithBalance, "id" | "archivedAt">,
): { kind: "account" | "pot"; id: Id }[] {
  return kind === "pot" && account.archivedAt !== null
    ? [
        { kind: "account", id: account.id },
        { kind, id },
      ]
    : [{ kind, id }];
}
