// What /accounts and its details render, from the local store (local-first
// plan, Task WP1): `accountsBundle` (the shapes `load-accounts.ts` read from
// the services) and the detail's _Historique_ from the store's search, as
// `loadHistory` asked the server for it. Pure.
import {
  accountsBundle,
  type IsoDate,
  type LocalState,
  searchTransactions,
  type Transaction,
  type TransactionsListQuery,
} from "@pocket/shared";
import type { AccountsData, Selection } from "@/ui/accounts/accounts-view";
import { newestFirst } from "@/ui/activity/days";

/** How many operations a detail's _Historique_ shows. */
const HISTORY_LIMIT = 200;

export function accountsScreenData(
  state: LocalState,
  { today, selection }: { today: IsoDate; selection: Selection },
): { data: AccountsData; history: Transaction[]; exists: boolean } {
  const data: AccountsData = accountsBundle(state, { today });
  if (selection === null) return { data, history: [], exists: true };
  if (!selectionExists(data, selection)) {
    return { data, history: [], exists: false };
  }
  return { data, history: historyOf(state, data, selection), exists: true };
}

function list(state: LocalState, query: TransactionsListQuery): Transaction[] {
  const found = searchTransactions(state, { ...query, limit: HISTORY_LIMIT });
  return "transactions" in found ? found.transactions : [];
}

/**
 * A detail's _Historique_ (accounts.md § Account detail, § Pot detail, §
 * Loan detail): the operations on the account (either side), on the pot
 * (in or out), or a loan's payments (its bill line's rows and the
 * adjustments on it), newest first.
 */
function historyOf(
  state: LocalState,
  data: AccountsData,
  selection: NonNullable<Selection>,
): Transaction[] {
  switch (selection.kind) {
    case "account":
      return list(state, { accountId: [selection.id] });
    case "pot":
      return list(state, { potId: [selection.id] }).filter(
        (tx) => tx.potId === selection.id || tx.toPotId === selection.id,
      );
    case "loan": {
      const line = data.lines.find((l) => l.loanAccountId === selection.id);
      const payments = line ? list(state, { lineId: [line.id] }) : [];
      const own = list(state, { accountId: [selection.id] });
      const unique = new Map([...payments, ...own].map((tx) => [tx.id, tx]));
      return [...unique.values()].sort(newestFirst);
    }
  }
}

/** A detail's subject still exists (archived ones are read in _Comptes archivés_). */
export function selectionExists(
  data: AccountsData,
  selection: NonNullable<Selection>,
): boolean {
  switch (selection.kind) {
    case "account":
      return data.accounts.some(
        (a) =>
          a.id === selection.id && a.kind !== "loan" && a.archivedAt === null,
      );
    case "pot":
      return data.pots.some(
        (p) => p.id === selection.id && p.archivedAt === null,
      );
    case "loan":
      return data.accounts.some(
        (a) =>
          a.id === selection.id && a.kind === "loan" && a.archivedAt === null,
      );
  }
}
