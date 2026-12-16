import type { Id } from "../../domain/primitives";
import type { AccountsBundle } from "../../views/accounts";
import { ACCOUNTS_COPY } from "../accounts";
import { COMPTES_COPY as copy } from "./copy";

/** Loans are accounts. Removing one is reversible and does not silently
 * remove a payment from the spending plan or change past transactions. */
export function archiveChoice(
  b: AccountsBundle,
  kind: "account" | "pot" | "loan",
  id: Id,
) {
  if (kind === "pot") {
    const pot = b.pots.find((p) => p.id === id && !p.archivedAt);
    return pot
      ? {
          question: copy.archivePot(pot.name),
          detail: null,
          confirm: copy.archive,
          saved: copy.potArchived,
          save: { type: "pot.archive" as const, id },
          undo: { type: "pot.unarchive" as const, id },
        }
      : null;
  }
  const account = b.accounts.find((a) => a.id === id && !a.archivedAt);
  const loan = kind === "loan";
  if (!account || (account.kind === "loan") !== loan) return null;
  const hasLine =
    loan && b.lines.some((l) => l.loanAccountId === id && !l.archivedAt);
  return {
    question: loan
      ? `Supprimer le prêt ${account.name} ?`
      : copy.archiveAccount(account.name),
    detail: loan
      ? hasLine
        ? "Le prêt sera archivé. Sa mensualité reste dans ton plan."
        : "Le prêt sera archivé."
      : null,
    confirm: loan ? "Supprimer" : copy.archive,
    saved: ACCOUNTS_COPY.accountArchived,
    save: { type: "account.archive" as const, id },
    undo: { type: "account.unarchive" as const, id },
  };
}
