// _Supprimer_ on an account or a pot made by mistake (patterns § Confirmations).
// An account asks first; a pot goes at once. Both come back with _Annuler_.
import { accountDeletion, potDeletion } from "../../commands/removals";
import type { Id } from "../../domain/primitives";
import type { LocalState } from "../../local/types";
import type { AccountsBundle } from "../../views/accounts";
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
