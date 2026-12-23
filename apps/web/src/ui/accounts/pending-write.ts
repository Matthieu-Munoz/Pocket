// What the slips on Comptes write with, before any sheet is loaded.
import {
  ApiError,
  accountsBundle,
  accountUndoCheck,
  COMPTES_COPY as copy,
  type Id,
  type IsoDate,
  type LocalState,
  type PendingShown,
  pendingGuard,
  pendingReview,
  settlementId,
} from "@pocket/shared";
import type { Run } from "@/ui/plan/local-data";

export type SheetWriter = {
  corrected?: (id: Id, balance: number) => void;
  today: IsoDate;
  latest: () => LocalState;
  run: Run;
  ignore: (command: { type: "transfer.delete"; id: Id }) => Promise<void>;
  show: (message: string, undo?: () => Promise<void>) => void;
};
export type PendingAction = "done" | "ignore";

/** A write refused: what it was read from has changed. */
export const conflict = (message: string) =>
  new ApiError(409, "conflict", message);

/** One lifetime per open form, or one per pending id for the slip and
 * its detail. The second activation waits for the original outcome. */
export function saveOnce() {
  const pending = new Map<string, Promise<void>>();
  return (key: string, save: () => Promise<void>) => {
    const busy = pending.get(key);
    if (busy) return busy;
    const job = save().finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  };
}

type Undo = { type: "transaction.delete" | "transfer.restore"; id: Id };
/** Says what was written, with _Annuler_ while it can still be taken back. */
export function saved(
  writer: SheetWriter,
  message: string,
  undo: Undo | null,
  confirmedId?: Id,
) {
  const check = undo && accountUndoCheck(writer.latest(), undo, confirmedId);
  writer.show(
    message,
    undo && check
      ? async () => {
          const problem = check(writer.latest());
          if (problem) throw conflict(problem);
          await writer.run({ ...undo, ...check.guard });
        }
      : undefined,
  );
}

export async function savePending(
  writer: SheetWriter,
  id: Id,
  action: PendingAction,
  shown?: PendingShown,
) {
  const state = writer.latest();
  const tx = settlementId(
    id,
    state.get("pendingTransfer", id)?.transferTransactionId,
  );
  const review = pendingReview(
    accountsBundle(state, { today: writer.today }),
    id,
    tx,
    shown,
  );
  if (!review) throw conflict(copy.goneTransfer);
  const guard = pendingGuard(state, id);
  if (action === "done") {
    const done = await writer.run<"transfer.done">({
      ...review.done.command,
      ...guard,
    });
    // transfer.done also answers a confirmation made on another device.
    if (done.transaction.id !== tx) throw conflict(copy.goneTransfer);
  } else {
    await writer.ignore({ ...review.ignore.command, ...guard });
  }
  saved(
    writer,
    review[action].saved,
    review[action].undo,
    action === "done" ? id : undefined,
  );
}
