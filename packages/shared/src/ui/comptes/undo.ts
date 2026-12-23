import { ledgerPendingTransfers } from "../../commands/late-changes";
import type { Id } from "../../domain/primitives";
import type { LocalState } from "../../local/types";
import { COMPTES_COPY as copy } from "./copy";

const kindOf = {
  "line.patch": "line",
  "transaction.delete": "transaction",
  "transfer.restore": "pendingTransfer",
  "account.star": "account",
  "account.patch": "account",
  "account.delete": "account",
  "account.restore": "account",
  "pot.patch": "pot",
  "pot.delete": "pot",
  "pot.restore": "pot",
  "account.unarchive": "account",
  "pot.unarchive": "pot",
} as const;

/** Keep the revisions of the saved records the inverse command would touch.
 * Confirming a slip links two records. Ignoring one can unlink its expense.
 * Check the revision even if a newer value looks identical. */
export function accountUndoCheck(
  state: LocalState,
  undo: { type: keyof typeof kindOf; id: Id },
  pendingId?: Id,
) {
  const watch = (kind: (typeof kindOf)[keyof typeof kindOf], id: Id) => ({
    kind,
    id,
    revision: state.record(kind, id)?.hlc ?? "",
  });
  const targets = [watch(kindOf[undo.type], undo.id)];
  if (undo.type === "transfer.restore") {
    const source = state.record("pendingTransfer", undo.id)?.data
      ?.sourceTransactionId;
    if (source) targets.push(watch("transaction", source));
  }
  if (pendingId) targets.push(watch("pendingTransfer", pendingId));
  const check = (latest: LocalState) => {
    if (
      pendingId &&
      latest.get("pendingTransfer", pendingId)?.transferTransactionId !==
        undo.id
    )
      return copy.changedRecord;
    return targets.every(
      ({ kind, id, revision }) =>
        revision && latest.record(kind, id)?.hlc === revision,
    )
      ? null
      : copy.changedRecord;
  };
  return Object.assign(check, { guard: { ifUnchanged: targets } });
}

/** The confirmation or dismissal must still refer to the displayed slip. */
export function pendingGuard(state: LocalState, id: Id) {
  return {
    expectedAmount: ledgerPendingTransfers(state).find((p) => p.id === id)
      ?.amount,
    ifUnchanged: [
      {
        kind: "pendingTransfer" as const,
        id,
        revision: state.record("pendingTransfer", id)?.hlc ?? "",
      },
    ],
  };
}
