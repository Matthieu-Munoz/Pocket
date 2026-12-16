// Entry points, transfer names for Home and nested savings rows for setup.

import {
  ACCOUNTS_COPY,
  type AccountRowView,
  type AccountsBundle,
  type AccountWithBalance,
  accountRowView,
  type Cents,
  type GroupColor,
  type Id,
  nestedPotSpoken,
  type PendingRowView,
  type PendingTransfer,
  type PotPace,
  type PotTileView,
  type PotWithBalance,
  pendingExpenseName,
  pendingRowView,
  potTileView,
  unassignedSpoken,
} from "@pocket/shared";
/** The account, pot or loan shown in the detail (pane or page). */
export type Selection = { kind: "account" | "pot" | "loan"; id: Id } | null;
export type AccountsData = AccountsBundle;
export const accountHref = (id: Id) => `/accounts/${id}`;
export const potHref = (id: Id) => `/accounts/pots/${id}`;
/** Home's _Voir_ lands here (accounts.md § Entry points). */
export const PENDING_ANCHOR = "virements";
/** Pots carry no colour: their avatar sits on their savings line's group fill, Épargne's by default. */
const POT_COLOR: GroupColor = "mimosa";

const active = <T extends { archivedAt: string | null }>(x: T) =>
  x.archivedAt === null;

/** Without the engine's figures (before setup's start day): the pot's own fields. */
function paceOf(
  pot: PotWithBalance,
  data: Pick<AccountsData, "paces">,
): PotPace {
  return (
    data.paces[pot.id] ?? {
      monthly: 0,
      months: 0,
      targetAmount: pot.targetAmount,
      targetMonth: pot.targetMonth,
      projectedAtTarget: null,
      neededMonthly: null,
      reachedIn: null,
      fromBill: null,
    }
  );
}

const nameOf = (
  list: readonly { id: string; name: string }[],
  id: string | null,
) => (id === null ? null : (list.find((x) => x.id === id)?.name ?? null));

/** The group colour of a pot's savings line (its avatar's fill). */
export function potColor(
  pot: { id: Id },
  data: Pick<AccountsData, "lines" | "groups">,
): GroupColor {
  const line = data.lines.find(
    (l) => l.kind === "savings" && l.potId === pot.id && active(l),
  );
  const group = line && data.groups.find((g) => g.id === line.groupId);
  return group?.color ?? POT_COLOR;
}

/** A pending row's avatar: the pot's icon on its fill, or the account's. */
export type PendingAvatar =
  | { kind: "pot"; icon: string; color: GroupColor }
  | { kind: "account"; account: AccountWithBalance["kind"] };

/** Home’s transfer row and its two avatars. */
export type PendingLook = {
  transfer: PendingTransfer;
  view: PendingRowView;
  /** The source's avatar. */
  avatar: PendingAvatar;
  /** The destination's avatar, after the arrow (round 2, item 9). */
  target: PendingAvatar;
};
export type PendingWorld = Pick<
  AccountsData,
  "current" | "lines" | "groups" | "expenses"
> & {
  accounts: readonly Pick<AccountWithBalance, "id" | "name" | "kind">[];
  pots: readonly { id: Id; name: string; icon: string }[];
};

/**
 * The words a pending transfer's row needs: the pot, the other side, the
 * expense (its detail's name) and what the row's why calls it
 * (`pendingExpenseName`: its name, description or line), null when none.
 */
export function pendingNames(
  p: PendingTransfer,
  data: PendingWorld,
): {
  pot: string;
  account: string;
  expense: string | null;
  forExpense: string | null;
} {
  const potId = p.fromPotId ?? p.toPotId;
  const otherAccount = p.fromPotId !== null ? p.toAccountId : p.fromAccountId;
  const source =
    p.sourceTransactionId === null
      ? null
      : data.expenses[p.sourceTransactionId];
  const expense = source
    ? (source.description ??
      nameOf(data.lines, source.lineId) ??
      source.name ??
      "Hors plan")
    : null;
  return {
    pot: nameOf(data.pots, potId) ?? "",
    account: nameOf(data.accounts, otherAccount) ?? "",
    expense,
    forExpense: pendingExpenseName(
      source,
      source ? nameOf(data.lines, source.lineId) : null,
    ),
  };
}

/** A pending transfer's row view and its two avatars, source → destination. */
export function pendingLook(
  p: PendingTransfer,
  data: PendingWorld,
): PendingLook {
  const potId = p.fromPotId ?? p.toPotId;
  const pot = data.pots.find((x) => x.id === potId) ?? null;
  const accountAvatar = (id: Id): PendingAvatar => ({
    kind: "account",
    account: data.accounts.find((a) => a.id === id)?.kind ?? "current",
  });
  const potAvatar: PendingAvatar | null = pot
    ? { kind: "pot", icon: pot.icon, color: potColor(pot, data) }
    : null;
  return {
    transfer: p,
    view: pendingRowView(p, pendingNames(p, data), data.current),
    avatar:
      p.fromPotId !== null && potAvatar
        ? potAvatar
        : accountAvatar(p.fromAccountId),
    target:
      p.toPotId !== null && potAvatar
        ? potAvatar
        : accountAvatar(p.toAccountId),
  };
}
export type AccountItem = {
  account: AccountWithBalance;
  view: AccountRowView;
  href: string;
};
export type PotItem = {
  pot: PotWithBalance;
  view: PotTileView;
  color: GroupColor;
  href: string;
  /**
   * Nested under its account (pocket-components § Account row, Nested
   * pots): the tile's label with the account, _Poche Voyage, dans Livret A,
   * 1800 euros, …_
   */
  nestedSpoken: string;
};
/** What a savings account holds outside its pots (ink, no avatar). */
export type Unassigned = {
  amount: Cents;
  /**
   * The pots hold more than the account (Phase 7, audit item 14): the row is
   * the sentence _Les poches dépassent le solde de 20 €._, no figure on
   * the amount column; null otherwise.
   */
  excess: string | null;
  /** _Sans poche, 203 euros 32._, or the sentence. */
  spoken: string;
};
export function accountItem(
  account: AccountWithBalance,
  data: Pick<AccountsData, "defaultAccountId"> & {
    pots: readonly { accountId: Id; archivedAt: string | null }[];
  },
): AccountItem {
  return {
    account,
    view: accountRowView(account, {
      isDefault: account.id === data.defaultAccountId,
      potCount: data.pots.filter((p) => p.accountId === account.id && active(p))
        .length,
    }),
    href: accountHref(account.id),
  };
}

/** The part of the stored world a pot's row reads (Comptes, setup step 3). */
export type PotWorld = Pick<
  AccountsData,
  "current" | "paces" | "lines" | "groups"
> & { accounts: readonly { id: Id; name: string }[] };

export function potItem(pot: PotWithBalance, data: PotWorld): PotItem {
  const account = nameOf(data.accounts, pot.accountId) ?? "";
  const view = potTileView(pot, paceOf(pot, data), account, {
    current: data.current,
  });
  return {
    pot,
    view,
    color: potColor(pot, data),
    href: potHref(pot.id),
    nestedSpoken: nestedPotSpoken(view),
  };
}

/** _Sans poche_ under an account's pots: null when there is none to show. */
export function unassignedOf(
  account: { balance: Cents },
  pots: readonly { balance: Cents }[],
): Unassigned | null {
  if (pots.length === 0) return null;
  const amount = account.balance - pots.reduce((sum, p) => sum + p.balance, 0);
  if (amount === 0) return null;
  if (amount < 0) {
    return {
      amount,
      excess: ACCOUNTS_COPY.potsOver(-amount as Cents),
      spoken: ACCOUNTS_COPY.potsOverSpoken(-amount as Cents),
    };
  }
  return {
    amount,
    excess: null,
    spoken: unassignedSpoken(amount),
  };
}
