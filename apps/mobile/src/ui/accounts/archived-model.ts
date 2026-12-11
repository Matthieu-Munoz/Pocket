// _Comptes archivés_ with archived pots (Phase 6 plan, Open questions 1;
// the audit's A1: pots nested under their account, one balance style).
// Listed: every archived account, and every active account holding an
// archived pot, in Comptes' order, each with its archived pots under it. A
// pot of an archived account brings its account back first (the server
// refuses a pot whose account is archived).
import {
  ACCOUNTS_COPY,
  type AccountWithBalance,
  formatMoney,
  type PotWithBalance,
  spokenMoney,
} from "@pocket/shared";

/** A pot is a _poche_: _Archivée_ (09-content § Archived). */
const POT_ARCHIVED = "Archivée";

export type ArchivedAccountEntry = {
  account: AccountWithBalance;
  /** The account itself is archived (its row has _Désarchiver_). */
  archived: boolean;
  pots: PotWithBalance[];
};

export function archivedAccountEntries(
  accounts: readonly AccountWithBalance[],
  pots: readonly PotWithBalance[],
): ArchivedAccountEntry[] {
  return accounts
    .map((account) => ({
      account,
      archived: account.archivedAt !== null,
      pots: pots.filter(
        (p) => p.accountId === account.id && p.archivedAt !== null,
      ),
    }))
    .filter((e) => e.archived || e.pots.length > 0);
}

export type ArchivedPotView = {
  name: string;
  meta: string;
  /** Cents always, muted like an archived account's. */
  balance: string;
  spoken: string;
  unarchiveLabel: string;
};

export function archivedPotView(pot: PotWithBalance): ArchivedPotView {
  return {
    name: pot.name,
    meta: POT_ARCHIVED,
    balance: formatMoney(pot.balance, { centsMode: "always" }),
    spoken: `Poche ${pot.name}, solde ${spokenMoney(pot.balance)}, ${POT_ARCHIVED.toLocaleLowerCase("fr-FR")}.`,
    unarchiveLabel: `${ACCOUNTS_COPY.unarchive} ${pot.name}`,
  };
}

/** The writes a pot's _Désarchiver_ makes, in order. */
export function unarchivePotSteps(
  account: Pick<AccountWithBalance, "archivedAt">,
): ("account" | "pot")[] {
  return account.archivedAt !== null ? ["account", "pot"] : ["pot"];
}
