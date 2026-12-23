// _Supprimer_ on an account or a pot made by mistake, and its undo (actions
// round, contracts; 09-content § Confirmations, patterns § Confirmations).
// A deleted account or pot reads as missing wherever something still names it
// (design §7.3). An account that was used is archived instead. A pot needs
// only to be empty, with nothing to give back and no line on it: its past
// transfers stay, read as their accounts' own, and stay editable
// (`checkPots`, transactions.ts). One a closed month's split names is archived
// too: the close would no longer say where its leftover went.
//
// An account typed twice at setup is in the first month's opening
// (`month.begin`). Its deletion takes its balance out, or _Reste à dépenser_
// would count money that never was; its undo puts it back. Once that month is
// closed too: the close's own figures are stored with it and stay, the
// difference is carried as any late change.
//
// The deletion is an ordinary tombstone, which every shipped app merges; it
// keeps the row for 30 days, which is what the undo writes back.
import type { Account } from "../domain/accounts";
import type { Cents, Id } from "../domain/primitives";
import type { IsoDateTime, LocalState } from "../local/types";
import { balanceInputs, balanceOfPot } from "../views/rows";
import { conflict, done, notFound, settingsOf } from "../views/support";
import { OPENING_KINDS } from "./first-month";
import { firstMonthRecord } from "./late-changes";
import { potWrite } from "./pots";
import type { CommandHandlers, Ok, RecordWrite } from "./types";

export const ACCOUNT_IN_USE =
  "Possible seulement s’il n’a aucune opération. Sinon, archive-le.";
export const POT_NOT_EMPTY = "Vide la poche d’abord.";
export const POT_HAS_LINES =
  "Des lignes l’utilisent encore. Archive-la plutôt.";
export const POT_CLOSED_A_MONTH =
  "Elle a servi à clôturer un mois. Archive-la plutôt.";

/** Whether _Supprimer_ is possible, or what stands in its way. */
export type Deletion<R extends string> =
  | { allowed: true }
  | { allowed: false; reason: R; message: string };
export type AccountDeletion = Deletion<
  "default" | "operations" | "pots" | "lines"
>;
export type PotDeletion = Deletion<"balance" | "owed" | "lines" | "closed">;

/** For a menu to offer _Supprimer_ or say why not; null for an unknown account. */
export function accountDeletion(
  state: LocalState,
  id: Id,
): AccountDeletion | null {
  if (!state.get("account", id)) return null;
  const no = (reason: "default" | "operations" | "pots" | "lines") =>
    ({ allowed: false, reason, message: ACCOUNT_IN_USE }) as const;
  if (settingsOf(state)?.defaultAccountId === id) return no("default");
  // Deleted rows count until they are wiped: their undo needs the account.
  if (
    state
      .records("transaction")
      .some(
        ({ data }) =>
          data && (data.accountId === id || data.toAccountId === id),
      ) ||
    state
      .records("pendingTransfer")
      .some(
        ({ data }) =>
          data && (data.fromAccountId === id || data.toAccountId === id),
      )
  )
    return no("operations");
  if (state.all("pot").some((p) => p.accountId === id)) return no("pots");
  if (
    state
      .all("line")
      .some((l) => l.defaultAccountId === id || l.loanAccountId === id)
  )
    return no("lines");
  return { allowed: true };
}

/** For a menu to offer _Supprimer_ or say why not; null for an unknown pot. */
export function potDeletion(
  state: LocalState,
  id: Id,
  /** What it may still hold: its starting money, about to be taken back. */
  held: Cents = 0,
): PotDeletion | null {
  const pot = state.get("pot", id);
  if (!pot) return null;
  const { balance, owedBack } = balanceOfPot(pot, balanceInputs(state));
  if (balance !== held)
    return { allowed: false, reason: "balance", message: POT_NOT_EMPTY };
  if (
    owedBack !== 0 ||
    // A close's leftover on its way in counts too.
    state
      .all("pendingTransfer")
      .some(
        (p) =>
          p.doneAt === null &&
          p.deletedAt === null &&
          (p.fromPotId === id || p.toPotId === id),
      )
  )
    return { allowed: false, reason: "owed", message: POT_NOT_EMPTY };
  if (
    state
      .all("monthClose")
      .some(
        ({ reopenedAt, leftoverChoice }) =>
          reopenedAt === null &&
          leftoverChoice?.kind === "pot" &&
          leftoverChoice.potId === id,
      )
  )
    return { allowed: false, reason: "closed", message: POT_CLOSED_A_MONTH };
  // Its lines would go on saving into nothing.
  if (state.all("line").some((l) => l.potId === id || l.paidFromPotId === id))
    return {
      allowed: false,
      reason: "lines",
      message: POT_HAS_LINES,
    };
  return { allowed: true };
}

/**
 * The first month's opening less the account's balance, or with it again: one
 * the opening holds, which an account with no operation gave its starting
 * balance. `deletedAt`: for the undo, when it was deleted.
 *
 * It works from the account as it is now. Two devices deleting different
 * accounts before they sync lose one of the two (one opening, last write wins).
 */
function openingWrite(
  state: LocalState,
  account: Account,
  sign: 1 | -1,
  now: IsoDateTime,
  deletedAt: IsoDateTime | null = null,
): RecordWrite[] {
  const first = firstMonthRecord(state);
  if (!first) return [];
  const start = Date.parse(first.at);
  const before = (at: IsoDateTime | null) =>
    at !== null && Date.parse(at) <= start;
  if (
    account.startingBalance === 0 ||
    !before(account.createdAt) ||
    // Archived or deleted before the start, it wasn't in it.
    before(account.archivedAt) ||
    before(deletedAt) ||
    !OPENING_KINDS.includes(account.kind)
  )
    return [];
  const opening = first.opening + sign * account.startingBalance;
  return [
    {
      kind: "firstMonth",
      id: first.id,
      data: { ...first, opening, updatedAt: now },
    },
  ];
}

export const removalCommands: CommandHandlers<
  "account.delete" | "account.restore" | "pot.delete" | "pot.restore"
> = {
  "account.delete": (state, { id }, ctx) => {
    const account = state.get("account", id);
    const deletion = accountDeletion(state, id);
    if (!account || !deletion) return notFound();
    if (!deletion.allowed) return conflict(deletion.message);
    return done<Ok>(
      [
        { kind: "account", id, data: null },
        ...openingWrite(state, account, -1, ctx.now),
      ],
      { ok: true },
    );
  },

  /** The row its tombstone kept; 404 once wiped. Not deleted, it writes nothing. */
  "account.restore": (state, { id }, ctx) => {
    const stored = state.record("account", id);
    if (!stored?.data) return notFound();
    if (stored.deletedAt === null) return done([], stored.data);
    const row = { ...stored.data, updatedAt: ctx.now };
    return done(
      [
        { kind: "account", id, data: row },
        ...openingWrite(state, stored.data, 1, ctx.now, stored.deletedAt),
      ],
      row,
    );
  },

  "pot.delete": (state, { id }) => {
    const deletion = potDeletion(state, id);
    if (!deletion) return notFound();
    if (!deletion.allowed) return conflict(deletion.message);
    return done<Ok>([{ kind: "pot", id, data: null }], { ok: true });
  },

  /** As `account.restore`; 404 too when its account is gone. */
  "pot.restore": (state, { id }, ctx) => {
    const stored = state.record("pot", id);
    if (!stored?.data) return notFound();
    if (stored.deletedAt === null) return done([], stored.data);
    if (!state.get("account", stored.data.accountId)) return notFound();
    const row = { ...stored.data, updatedAt: ctx.now };
    return done([potWrite(row)], row);
  },
};
