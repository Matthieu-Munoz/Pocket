// _Supprimer_ on an account or a pot made by mistake, and its undo (actions
// round, contracts; 09-content § Confirmations, patterns § Confirmations).
// A deleted account or pot reads as missing wherever something still names it
// (design §7.3). An account that was used is archived instead. A pot needs
// only to be empty, with nothing to give back and no line on it: its past
// transfers stay, read as their accounts' own, and stay editable
// (`checkPots`, transactions.ts).
//
// The deletion is an ordinary tombstone, which every shipped app merges; it
// keeps the row for 30 days, which is what the undo writes back.
import { ERROR_MESSAGES } from "../api/errors";
import type { Id } from "../domain/primitives";
import type { LocalState } from "../local/types";
import { balanceInputs, balanceOfPot } from "../views/rows";
import { conflict, done, notFound, settingsOf } from "../views/support";
import { potWrite } from "./pots";
import type { CommandHandlers, Ok } from "./types";

export const ACCOUNT_IN_USE =
  "Possible seulement s’il n’a aucune opération. Sinon, archive-le.";
export const POT_NOT_EMPTY = "Vide la poche d’abord.";

/** Whether _Supprimer_ is possible, or what stands in its way. */
export type Deletion<R extends string> =
  | { allowed: true }
  | { allowed: false; reason: R; message: string };
export type AccountDeletion = Deletion<
  "default" | "operations" | "pots" | "lines"
>;
export type PotDeletion = Deletion<"balance" | "owed" | "lines">;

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
export function potDeletion(state: LocalState, id: Id): PotDeletion | null {
  const pot = state.get("pot", id);
  if (!pot) return null;
  const { balance, owedBack } = balanceOfPot(pot, balanceInputs(state));
  if (balance !== 0)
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
  // Its lines would go on saving into nothing. 09-content has no words for
  // this yet: the generic refusal, as `pot.unarchive`'s.
  if (state.all("line").some((l) => l.potId === id || l.paidFromPotId === id))
    return {
      allowed: false,
      reason: "lines",
      message: ERROR_MESSAGES.invalid,
    };
  return { allowed: true };
}

export const removalCommands: CommandHandlers<
  "account.delete" | "account.restore" | "pot.delete" | "pot.restore"
> = {
  "account.delete": (state, { id }) => {
    const deletion = accountDeletion(state, id);
    if (!deletion) return notFound();
    if (!deletion.allowed) return conflict(deletion.message);
    return done<Ok>([{ kind: "account", id, data: null }], { ok: true });
  },

  /** The row its tombstone kept; 404 once wiped. Not deleted, it writes nothing. */
  "account.restore": (state, { id }, ctx) => {
    const stored = state.record("account", id);
    if (!stored?.data) return notFound();
    if (stored.deletedAt === null) return done([], stored.data);
    const row = { ...stored.data, updatedAt: ctx.now };
    return done([{ kind: "account", id, data: row }], row);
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
