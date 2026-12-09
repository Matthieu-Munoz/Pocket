// What Comptes reads (Phase 4 plan, Lane mobile-pots-data): the phone's
// accounts, pots, loans and pending transfers, with the queue applied
// (view.ts), so they move offline exactly as online. Pure; `useAccounts`
// (accounts.ts) runs it on the store's data.
import {
  type AccountWithBalance,
  type Cents,
  type Id,
  type IsoDate,
  type PendingTransfer,
  type PotWithBalance,
  potAvailable,
} from "@pocket/shared";
import type { LocalData } from "./view";

export type PotWithAvailable = PotWithBalance & {
  /** What the pot can still cover: its balance minus what it owes back. */
  available: Cents;
};

export type AccountsData = {
  /** Accounts that aren't loans or archived, in their order. */
  accounts: AccountWithBalance[];
  /** Pots not archived, in accounts not archived, in their order. */
  pots: PotWithAvailable[];
  /** Loans not archived, in their order: `balance` is what is still owed. */
  loans: AccountWithBalance[];
  /** Live transfers not done yet, oldest first (_Virements à faire_; the badge counts them). */
  pending: PendingTransfer[];
  /** Every account's _Vérifié le_ date (null: never checked), archived ones included. */
  checkedOn: Record<Id, IsoDate | null>;
  /** `local`: the phone's figures, online. `offline`: the same, with no connection. */
  state: "local" | "offline";
};

const bySortOrder = <T extends { sortOrder: number }>(a: T, b: T) =>
  a.sortOrder - b.sortOrder;

/** Comptes' data from the phone's data (null before the first bootstrap: empty lists). */
export function accountsFrom(
  data: LocalData | null,
  online: boolean,
): AccountsData {
  const state = online ? "local" : "offline";
  if (!data)
    return {
      accounts: [],
      pots: [],
      loans: [],
      pending: [],
      checkedOn: {},
      state,
    };
  const live = data.accounts.filter((a) => a.archivedAt === null);
  const liveIds = new Set(live.map((a) => a.id));
  const checkedOn: Record<Id, IsoDate | null> = {};
  for (const a of data.accounts) checkedOn[a.id] = a.checkedOn;
  return {
    accounts: live.filter((a) => a.kind !== "loan").sort(bySortOrder),
    pots: data.pots
      .filter((p) => p.archivedAt === null && liveIds.has(p.accountId))
      .sort(bySortOrder)
      .map((p) => ({ ...p, available: potAvailable(p) })),
    loans: live.filter((a) => a.kind === "loan").sort(bySortOrder),
    pending: data.pendingTransfers
      .filter((p) => p.doneAt === null && p.deletedAt === null)
      .sort(
        (a, b) =>
          a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      ),
    checkedOn,
    state,
  };
}
