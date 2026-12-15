// Setup step 3's pots (setup.md § Step 3), shown the way Comptes does
// (visual hierarchy audit, A1 and S6): each savings account as the header
// with its balance, its pots nested under it in the same balance style,
// _Non attribué_ last, so the check the step asks for is the list itself.
import type { AccountWithBalance, PotWithBalance } from "@pocket/shared";
import {
  type AccountItem,
  type AccountsData,
  accountItem,
  type PotItem,
  type PotWorld,
  potItem,
  type Unassigned,
  unassignedOf,
} from "@/ui/accounts/accounts-view";
import { AccountHeaderRow, NestedPots } from "@/ui/accounts/parts";

/** What setup knows (its step data): no engine pace before the start day. */
export type SetupPotsWorld = Omit<PotWorld, "paces"> &
  Pick<AccountsData, "defaultAccountId"> & {
    pots: readonly PotWithBalance[];
  };

export type SetupPots = {
  account: AccountItem;
  pots: PotItem[];
  /** Null without a pot, or when the pots go over the balance (the step's sentence says by how much). */
  unassigned: Unassigned | null;
};

/** One savings account's rows: the account, its pots in their order, the rest. */
export function setupPots(
  account: AccountWithBalance,
  world: SetupPotsWorld,
): SetupPots {
  const inside = world.pots
    .filter((p) => p.accountId === account.id && p.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const potWorld: PotWorld = { ...world, paces: {} };
  const unassigned = unassignedOf(account, inside);
  return {
    account: accountItem(account, world),
    pots: inside.map((p) => potItem(p, potWorld)),
    // Pots over the balance: Comptes' sentence as the last row (setup.md
    // § Step 3, decided at the merge of 7b).
    unassigned,
  };
}

/**
 * A savings account and its pots on step 3: the account row as a heading,
 * then the nested pot rows (Comptes' rows), each a button opening the pot
 * sheet.
 */
export function SavingsPots({
  account,
  world,
  headingId,
  onOpen,
}: {
  account: AccountWithBalance;
  world: SetupPotsWorld;
  headingId?: string;
  onOpen: (pot: PotWithBalance) => void;
}) {
  const rows = setupPots(account, world);
  return (
    <>
      <AccountHeaderRow item={rows.account} headingId={headingId} />
      {rows.pots.length > 0 ? (
        <NestedPots
          pots={rows.pots}
          unassigned={rows.unassigned}
          onOpen={(item) => onOpen(item.pot)}
        />
      ) : null}
    </>
  );
}
