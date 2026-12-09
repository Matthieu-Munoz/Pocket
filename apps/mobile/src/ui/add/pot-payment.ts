// Paying an expense from a pot in Add (add.md § Entry options, patterns
// § Paid from a pot): the pot picker's rows (each pot with what it can still
// cover, an empty one disabled with _La poche est vide_), the line under the
// amount (`potPaymentLine`: _180 € à reprendre de la poche Voyage_, or the
// shortfall as information), the option's label once set, and the edit rule:
// once the pot has been paid back (its repay done), the pot can't change.
// Pure; the data layer names the repay (`saveTransaction`).
import {
  ACCOUNTS_COPY,
  type Cents,
  type Group,
  type GroupColor,
  type Id,
  type Line,
  type PendingTransfer,
  type PotPaymentLine,
  type PotWithBalance,
  potPaymentLine,
  spendFromPot,
  type Transaction,
} from "@pocket/shared";

type PotIn = Pick<PotWithBalance, "id" | "name" | "accountId"> & {
  /** Balance minus what it owes back (`useAccounts`). */
  available: Cents;
};

export type PotChoice = {
  id: Id;
  name: string;
  accountId: Id;
  /** What it can cover for this expense: the edited expense's own undone repay counts back in. */
  available: Cents;
  disabled: boolean;
  /** _La poche est vide_ under an empty pot. */
  supporting: string | null;
};

/** The undone, live `potRepay` an expense already holds on its pot, if any. */
function ownRepay(
  pending: readonly PendingTransfer[],
  txId: Id | undefined,
): PendingTransfer | undefined {
  if (txId === undefined) return undefined;
  return pending.find(
    (p) =>
      p.kind === "potRepay" &&
      p.sourceTransactionId === txId &&
      p.doneAt === null &&
      p.deletedAt === null,
  );
}

/**
 * The pots Add offers, in their order: what each can still cover (for an
 * edit, plus what this expense already owes it back, as the server counts
 * it), empty ones disabled.
 */
export function potChoices(
  pots: readonly PotIn[],
  pending: readonly PendingTransfer[],
  editingId?: Id,
): PotChoice[] {
  const own = ownRepay(pending, editingId);
  return pots.map((p) => {
    const available =
      Math.max(0, p.available) +
      (own && own.fromPotId === p.id ? own.amount : 0);
    const disabled = available <= 0;
    return {
      id: p.id,
      name: p.name,
      accountId: p.accountId,
      available,
      disabled,
      supporting: disabled ? ACCOUNTS_COPY.potEmpty : null,
    };
  });
}

export type PotLookup = Map<Id, PotChoice>;

/** The choices by id. */
export function potLookup(
  pots: readonly PotIn[],
  pending: readonly PendingTransfer[],
  editingId?: Id,
): PotLookup {
  return new Map(potChoices(pots, pending, editingId).map((c) => [c.id, c]));
}

/**
 * The line under the amount with a pot chosen, live as the amount changes;
 * null with no pot or no amount yet.
 */
export function potLine(
  pots: PotLookup,
  potId: Id | null,
  amount: Cents | null,
): PotPaymentLine | null {
  if (potId === null || amount === null || amount <= 0) return null;
  const pot = pots.get(potId);
  if (!pot) return null;
  return potPaymentLine(
    spendFromPot(pot.available, amount),
    pot.name,
    pot.available,
  );
}

/**
 * A pot avatar's container (pocket-components § Avatars, Pot): the group
 * color of the savings line that feeds it; a pot nothing feeds is the white
 * object.
 */
export function potTone(
  potId: Id,
  lines: readonly Pick<Line, "kind" | "potId" | "groupId" | "archivedAt">[],
  groups: readonly Pick<Group, "id" | "color">[],
): GroupColor | "object" {
  const feeding =
    lines.find(
      (l) => l.kind === "savings" && l.potId === potId && l.archivedAt === null,
    ) ?? lines.find((l) => l.kind === "savings" && l.potId === potId);
  const group = feeding && groups.find((g) => g.id === feeding.groupId);
  return group ? group.color : "object";
}

/** The option's chip once set (09-content: _Payé avec la poche [nom]_). */
export function potChipLabel(name: string): string {
  return `Payé avec la poche ${name}`;
}

/**
 * Once its repay is done, an expense's pot can't change or be cleared (the
 * server answers 409): Add shows it but doesn't let it move.
 */
export function potLocked(
  original: Transaction | undefined,
  pending: readonly PendingTransfer[],
): boolean {
  if (!original) return false;
  return pending.some(
    (p) =>
      p.kind === "potRepay" &&
      p.sourceTransactionId === original.id &&
      p.deletedAt === null &&
      p.doneAt !== null,
  );
}
