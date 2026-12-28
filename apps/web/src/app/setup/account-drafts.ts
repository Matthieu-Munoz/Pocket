// Step 2's accounts as they are typed (onboarding design § Setup): each row
// waits for _Continuer_, with an id chosen once, so a second press, Retour or
// a failure halfway never makes a second copy.
import {
  ACCOUNT_KIND_LABELS,
  type AccountKind,
  type AccountWithBalance,
  type Cents,
  type Id,
  type IsoDate,
  type IsoDateTime,
  newId,
} from "@pocket/shared";
import { type SetupStore, saveAccount, startingFor } from "./setup-writes";

export type AccountDraft = {
  id: Id;
  kind: AccountKind;
  name: string;
  /** Null: nothing typed, saved as 0. */
  balance: Cents | null;
  /** Chosen as the default account in its sheet. */
  isDefault: boolean;
};

export type AccountsDraft = {
  /** Accounts to make, in the order they were added. */
  added: readonly AccountDraft[];
  /** Stored accounts whose balance was typed again. */
  balances: Readonly<Record<Id, Cents | null>>;
};

export const newDraft = (kind: AccountKind): AccountDraft => ({
  id: newId(),
  kind,
  name: ACCOUNT_KIND_LABELS[kind],
  balance: null,
  isDefault: false,
});

/** The draft as the account sheet reads one, with nothing stored behind it. */
export const draftAccount = (
  { id, kind, name, balance }: AccountDraft,
  today: IsoDate,
): AccountWithBalance => ({
  id,
  kind,
  name,
  startingBalance: balance ?? 0,
  balance: balance ?? 0,
  startingDate: today,
  sortOrder: 0,
  archivedAt: null,
  checkedOn: null,
  monthStart: [],
  starred: false,
  createdAt: `${today}T00:00:00.000Z` as IsoDateTime,
  updatedAt: `${today}T00:00:00.000Z` as IsoDateTime,
});

/** The step untouched: _Compte courant_ (`blank`) while there is no account. */
export const startingDraft = (
  accounts: readonly Pick<AccountWithBalance, "kind">[],
  blank: AccountDraft,
): AccountsDraft => ({
  added: accounts.some((a) => a.kind !== "loan") ? [] : [blank],
  balances: {},
});

/** Something here would be lost: an untouched _Compte courant_ isn't. */
export function hasAccountDraft(draft: AccountsDraft | null): boolean {
  if (draft === null) return false;
  const { added, balances } = draft;
  return (
    Object.keys(balances).length > 0 ||
    added.length > 1 ||
    added.some(
      (a) =>
        a.kind !== "current" ||
        a.balance !== null ||
        a.name !== ACCOUNT_KIND_LABELS.current,
    )
  );
}

/**
 * A balance typed in its row. A stored one that can't be read (`problem`)
 * doesn't wait here: the stored one shows again, never 0.
 */
export const withBalance = (
  { added, balances }: AccountsDraft,
  id: Id,
  balance: Cents | null,
  problem: string | null,
): AccountsDraft => {
  if (added.some((a) => a.id === id))
    return {
      added: added.map((a) => (a.id === id ? { ...a, balance } : a)),
      balances,
    };
  const { [id]: _, ...rest } = balances;
  return {
    added,
    balances: problem === null ? { ...rest, [id]: balance } : rest,
  };
};

export type AccountRow = {
  id: Id;
  kind: AccountKind;
  name: string;
  balance: Cents | null;
  /** The account as its sheet and its words read it, stored or not. */
  account: AccountWithBalance;
};

/** The rows with a balance to type: the stored accounts, then those added. */
export function accountRows(
  accounts: readonly AccountWithBalance[],
  { added, balances }: AccountsDraft,
  today: IsoDate,
): AccountRow[] {
  const mine = new Set(added.map((a) => a.id));
  const row = (
    account: AccountWithBalance,
    balance: Cents | null,
  ): AccountRow => ({
    id: account.id,
    kind: account.kind,
    name: account.name,
    balance,
    account: { ...account, balance: balance ?? 0 },
  });
  return [
    ...accounts
      .filter((a) => a.kind !== "loan" && !mine.has(a.id))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((a) =>
        row(a, a.id in balances ? (balances[a.id] ?? null) : a.balance),
      ),
    ...added.map((a) => row(draftAccount(a, today), a.balance)),
  ];
}

/** The account by default once saved: the one chosen here, else the stored one, else the first. */
export const defaultIdOf = (
  rows: readonly AccountRow[],
  draft: AccountsDraft,
  stored: Id | null,
): Id | null =>
  draft.added.find((a) => a.isDefault)?.id ?? stored ?? rows[0]?.id ?? null;

const KINDS: readonly AccountKind[] = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
];

/** The kinds still offered: those with no row yet, and a loan always. */
export const kindsLeft = (rows: readonly AccountRow[]): AccountKind[] => [
  ...KINDS.filter((kind) => !rows.some((r) => r.kind === kind)),
  "loan",
];

/** _Continuer_: the accounts added, then the balances typed again. */
export async function saveAccountDrafts(
  store: SetupStore,
  { added, balances }: AccountsDraft,
  now: {
    accounts: readonly AccountWithBalance[];
    today: IsoDate;
    defaultAccountId: Id | null;
  },
): Promise<void> {
  const { accounts, today, defaultAccountId } = now;
  for (const { id, kind, name, balance, isDefault } of added) {
    await saveAccount(store, {
      // Only a loan makes a group and a line, and a loan has its own sheet.
      ids: { account: id, group: id, line: id },
      // Stored already by a press that failed further on.
      account: accounts.find((a) => a.id === id) ?? null,
      name,
      kind,
      balance: balance ?? 0,
      today,
      isDefault,
      defaultAccountId,
      loanLine: null,
    });
  }
  for (const account of accounts) {
    if (!(account.id in balances)) continue;
    const typed = balances[account.id] ?? 0;
    if (typed !== account.balance)
      await store.run({
        type: "account.patch",
        id: account.id,
        body: { startingBalance: startingFor(account, typed) },
      });
  }
}
