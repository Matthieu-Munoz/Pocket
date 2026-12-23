// _Supprimer_ on an account or a pot made by mistake (patterns § Confirmations).
// An account asks first; a pot goes at once. Both come back with _Annuler_.
import {
  ACCOUNT_IN_USE,
  accountDeletion,
  potDeletion,
} from "../../commands/removals";
import type { CommandInput } from "../../commands/types";
import type { Id } from "../../domain/primitives";
import type { LocalState } from "../../local/types";
import type { AccountsBundle } from "../../views/accounts";
import { settingsOf } from "../../views/support";
import { ACCOUNTS_COPY } from "../accounts";
import { archiveChoice } from "./archive";
import { COMPTES_COPY as copy } from "./copy";

/** `blocked`: what stands in the way, in the words to show; else null. */
export function deleteChoice(
  state: LocalState,
  b: AccountsBundle,
  kind: "account" | "pot" | "loan",
  id: Id,
) {
  if (kind === "pot") {
    const pot = b.pots.find((p) => p.id === id && !p.archivedAt);
    const deletion = potDeletion(state, id);
    return pot && deletion
      ? {
          question: null,
          detail: null,
          confirm: copy.delete,
          blocked: deletion.allowed ? null : deletion.message,
          saved: copy.potDeleted,
          save: { type: "pot.delete" as const, id },
          undo: { type: "pot.restore" as const, id },
        }
      : null;
  }
  const account = b.accounts.find((a) => a.id === id && !a.archivedAt);
  const deletion = accountDeletion(state, id);
  if (!account || !deletion || (account.kind === "loan") !== (kind === "loan"))
    return null;
  return {
    question:
      kind === "loan"
        ? copy.deleteLoan(account.name)
        : copy.deleteAccount(account.name),
    detail: null,
    confirm: copy.delete,
    blocked: deletion.allowed ? null : deletion.message,
    saved: copy.accountDeleted,
    save: { type: "account.delete" as const, id },
    undo: { type: "account.restore" as const, id },
  };
}

/** A loan's _Supprimer_ always works: one that was used is archived (09-content
 * § Comptes), one with no operation and no line is really deleted. */
export function loanRemoval(state: LocalState, b: AccountsBundle, id: Id) {
  const choice = deleteChoice(state, b, "loan", id);
  return choice && choice.blocked === null
    ? { ...choice, question: choice.question ?? "" }
    : archiveChoice(b, "loan", id);
}

/**
 * _Supprimer_ in setup's account sheet, before the first month (SY-32). A
 * loan's bill line goes with it, unless a payment uses it: then the loan
 * stays. The default passes to the next everyday account, or savings. The
 * writes and their undo, each in its order; null once it is gone.
 */
export function setupAccountRemoval(state: LocalState, id: Id) {
  const account = state.get("account", id);
  if (!account || account.archivedAt) return null;
  const lines =
    account.kind === "loan"
      ? state.all("line").filter((l) => l.loanAccountId === id)
      : [];
  const isDefault = settingsOf(state)?.defaultAccountId === id;
  const next = isDefault
    ? state
        .all("account")
        .filter((a) => a.id !== id && a.kind !== "loan" && !a.archivedAt)
        .sort((a, b) => a.sortOrder - b.sortOrder)[0]
    : undefined;
  const deletion = accountDeletion(state, id);
  // What goes first, or moves, doesn't hold it. The default is asked before
  // the pots and the lines: with it out of the way, they are asked here.
  const heldBy = isDefault
    ? state.all("pot").some((p) => p.accountId === id) ||
      state.all("line").some((l) => l.defaultAccountId === id) ||
      state
        .records("transaction")
        .some(({ data: t }) => t?.accountId === id || t?.toAccountId === id)
    : deletion?.allowed === false &&
      (deletion.reason !== "lines" ||
        state
          .all("line")
          .some((l) => l.defaultAccountId === id && l.loanAccountId !== id));
  // Its payments are on the account that pays: only their line names it.
  // Deleted ones count, as everywhere: their undo needs the line.
  const paid = state
    .records("transaction")
    .some(({ data: t }) => lines.some((l) => l.id === t?.lineId));
  const blocked =
    isDefault && !next
      ? ACCOUNTS_COPY.defaultAccountReason
      : heldBy || paid
        ? ACCOUNT_IN_USE
        : null;
  const months = state
    .all("lineOverride")
    .filter((o) => lines.some((l) => l.id === o.lineId));
  const setDefault = (defaultAccountId: Id): CommandInput => ({
    type: "settings.patch",
    body: { defaultAccountId },
  });
  const commands: CommandInput[] = [
    ...(next ? [setDefault(next.id)] : []),
    ...lines.map((l) => ({ type: "line.delete" as const, id: l.id })),
    { type: "account.delete", id },
  ];
  const undo: CommandInput[] = [
    { type: "account.restore", id },
    ...lines.map(
      ({ createdAt: _c, updatedAt: _u, archivedAt: _a, ...body }) => ({
        type: "line.create" as const,
        body,
      }),
    ),
    ...months.map(({ lineId, month, amount }) => ({
      type: "lineOverride.put" as const,
      lineId,
      month,
      body: { amount },
    })),
    ...(next ? [setDefault(id)] : []),
  ];
  return { blocked, saved: copy.accountDeleted, commands, undo };
}
