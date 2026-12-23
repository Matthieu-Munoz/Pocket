import {
  ApiError,
  accountsBundle,
  accountUndoCheck,
  COMPTES_COPY,
  type CommandInput,
  correctionSaved,
  type Id,
  type LocalStore,
  type PendingShown,
  pendingGuard,
  pendingReview,
  settlementId,
} from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { useLocalStore } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { noteOwnChange } from "../own-change";
import { type CommandRunner, runOn } from "../plan/local-api";
import { writeErrorMessage } from "../plan/useOnline";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";

type Receipt = {
  /** Null: the change speaks for itself (a row that moved). */
  message: string | null;
  undo: (CommandInput & Parameters<typeof accountUndoCheck>[1]) | null;
  /** A later sync may have replaced the edit while the snackbar was open. */
  undoProblem?: () => string | null;
  quiet?: boolean;
};

function guardUndo(
  store: LocalStore,
  receipt: Receipt,
  pendingId?: Id,
): Receipt {
  if (!receipt.undo) return receipt;
  const check = accountUndoCheck(store.state, receipt.undo, pendingId);
  return {
    ...receipt,
    undo: { ...receipt.undo, ...check.guard },
    undoProblem: () => check(store.state),
  };
}

/** A sync can follow the write before its promise resolves. Keep this
 * write’s revisions, including both halves of a confirmed transfer. */
export async function saveWithUndo(
  store: LocalStore,
  command: CommandInput,
  receipt: Receipt,
  pendingId?: Id,
): Promise<Receipt | null> {
  let saved: Receipt | null = null;
  const outcome = await store.run(command, {
    beforeEmit: () => {
      noteOwnChange();
      saved = guardUndo(store, receipt, pendingId);
    },
  });
  if ("error" in outcome)
    throw new ApiError(400, outcome.error, outcome.message);
  return outcome.writes.length ? saved : null;
}

/** The correction command generates the adjustment ID. Its record must
 * still bear the clock of our commit when the ID becomes available. */
export async function saveCorrection(
  store: LocalStore,
  command: Extract<CommandInput, { type: "account.correct" }>,
) {
  let revision: string | undefined;
  const outcome = await store.run<"account.correct">(command, {
    beforeEmit: () => {
      noteOwnChange();
      revision = store.meta.lastHlc;
    },
  });
  if ("error" in outcome)
    throw new ApiError(400, outcome.error, outcome.message);
  const receipt = correctionSaved(outcome.result);
  const stale =
    receipt.undo &&
    (!revision ||
      store.state.record("transaction", receipt.undo.id)?.hlc !== revision);
  return {
    result: outcome.result,
    receipt: stale
      ? { ...receipt, undoProblem: () => COMPTES_COPY.changedRecord }
      : guardUndo(store, receipt),
  };
}

/** The store for a write the person asks for: its rows move (own-change). */
const ownWrites = (store: LocalStore): CommandRunner => ({
  get state() {
    return store.state;
  },
  run: (command) => store.run(command, { beforeEmit: noteOwnChange }),
});

type Show = ReturnType<typeof useSnackbar>["show"];

/** _Annuler_ in a snackbar: once, on the store the write was made on, unless
 * something newer stands in its way. Several commands run in their order. */
export function undoAction(
  store: LocalStore,
  show: Show,
  commands: () => readonly CommandInput[],
  problem?: () => string | null,
) {
  let undoing = false;
  return {
    label: COMPTES_COPY.undo,
    onPress: async () => {
      if (undoing) return;
      undoing = true;
      try {
        const refused = problem?.();
        if (refused) {
          show({ message: refused });
          return;
        }
        for (const command of commands())
          await runOn(ownWrites(store), command);
      } catch (e) {
        show({ message: writeErrorMessage(e) });
      }
    },
  };
}

/** A save, its retry and its undo all stay on the original local store.
 * A missing receipt is an obsolete action, never a successful edit. */
export function useAccountSave<K extends NonNullable<unknown>>(
  write: (store: LocalStore, action: K) => Promise<Receipt | null>,
  onSaved: (action: K) => void,
) {
  const store = useLocalStore();
  const snackbar = useSnackbar();
  const locked = useRef(false);
  const mounted = useRef(false);
  const [busy, setBusy] = useState<K | null>(null);
  const [error, setError] = useState<{ action: K; message: string } | null>(
    null,
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(action: K): Promise<boolean> {
    if (!store || locked.current || !mounted.current) return false;
    locked.current = true;
    setBusy(action);
    setError(null);
    let receipt: Receipt | null;
    try {
      receipt = await write(store, action);
    } catch (e) {
      if (mounted.current) {
        haptic("reject");
        setError({ action, message: writeErrorMessage(e) });
      }
      return false;
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(null);
    }
    if (!receipt || !mounted.current) return false;
    const { message, undo } = receipt;
    if (!receipt.quiet) haptic("confirm");
    onSaved(action);
    if (message !== null)
      snackbar.show({
        message,
        action: undo
          ? undoAction(store, snackbar.show, () => [undo], receipt.undoProblem)
          : undefined,
      });
    return true;
  }
  return {
    busy,
    error,
    submit,
    retry: () => {
      if (error) void submit(error.action);
    },
    clearError: () => setError(null),
    isBusy: () => locked.current,
  };
}

type PendingAction = "done" | "ignore";
export type PendingSaved = (id: Id, action: PendingAction) => void;
type PendingChoice = {
  id: Id;
  action: PendingAction;
  shown?: PendingShown;
  transactionId: Id;
};

/** Use the same command and the same undo on the front slip and its sheet.
 * A concurrent confirmation returns the existing transaction with no writes.
 * Neither that confirmation nor a repeated ignore is ours to undo. */
export function usePendingTransfer(onSaved?: PendingSaved) {
  const store = useLocalStore();
  const save = useAccountSave<PendingChoice>(
    async (store, { id, action, shown, transactionId }) => {
      const state = store.state;
      const b = accountsBundle(state, { today: deviceToday() });
      const review = pendingReview(b, id, transactionId, shown);
      if (!review) return null;
      const choice = review[action];
      return saveWithUndo(
        store,
        { ...choice.command, ...pendingGuard(state, id) },
        {
          message: choice.saved,
          undo: choice.undo,
          quiet: action === "ignore",
        },
        action === "done" ? id : undefined,
      );
    },
    ({ id, action }) => onSaved?.(id, action),
  );
  // A retry is tied to the exact sheet or slip that failed. Retire a
  // stale offer even if a later sync restores the previous amount.
  // A queued conflict asks for another look, never an automatic retry.
  const changed = save.error?.message === COMPTES_COPY.changedTransfer;
  const failed = save.error?.action;
  const stale =
    failed &&
    !changed &&
    (!store ||
      !pendingReview(
        accountsBundle(store.state, { today: deviceToday() }),
        failed.id,
        failed.transactionId,
        failed.shown,
      ));
  useEffect(() => {
    if (stale) save.clearError();
  }, [stale, save.clearError]);
  return {
    busy: save.busy?.id ?? null,
    error:
      save.error && !stale
        ? { ...save.error.action, message: save.error.message }
        : null,
    submit: (id: Id, action: PendingAction, seen?: PendingShown) =>
      save.submit({
        id,
        action,
        shown: seen,
        transactionId: settlementId(
          id,
          store?.state.get("pendingTransfer", id)?.transferTransactionId,
        ),
      }),
    retry: changed || !failed || stale ? undefined : () => save.submit(failed),
    isBusy: save.isBusy,
  };
}
