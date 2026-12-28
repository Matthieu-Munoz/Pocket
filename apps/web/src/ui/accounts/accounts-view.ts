// Entry points and transfer names for Home.

import {
  type AccountsBundle,
  type AccountWithBalance,
  type GroupColor,
  type Id,
  type PendingRowView,
  type PendingTransfer,
  pendingExpenseName,
  pendingRowView,
} from "@pocket/shared";
/** The account, pot or loan shown in the detail (pane or page). */
export type Selection = { kind: "account" | "pot" | "loan"; id: Id } | null;
export type AccountsData = AccountsBundle;
/** Home's _Voir_ lands here (accounts.md § Entry points). */
export const PENDING_ANCHOR = "virements";
/** Pots carry no colour: their avatar sits on their savings line's group fill, Épargne's by default. */
const POT_COLOR: GroupColor = "mimosa";

const active = <T extends { archivedAt: string | null }>(x: T) =>
  x.archivedAt === null;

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
