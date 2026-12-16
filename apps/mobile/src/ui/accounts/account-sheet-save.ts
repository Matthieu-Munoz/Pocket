import {
  ApiError,
  accountsBundle,
  COMPTES_COPY,
  type CommandInput,
  type Id,
  type LocalStore,
  newId,
  pendingReview,
} from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { useLocalStore } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { runOn } from "../plan/local-api";
import { writeErrorMessage } from "../plan/useOnline";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";

type Receipt = {
  message: string;
  undo: Extract<
    CommandInput,
    {
      type:
        | "transaction.delete"
        | "transfer.restore"
        | "line.patch"
        | "account.star"
        | "account.unarchive"
        | "pot.unarchive";
    }
  > | null;
  /** A later sync may have replaced the edit while the snackbar was open. */
  undoProblem?: () => string | null;
  quiet?: boolean;
};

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
      if (mounted.current) setError({ action, message: writeErrorMessage(e) });
      return false;
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(null);
    }
    if (!receipt || !mounted.current) return false;
    const { message, undo } = receipt;
    if (!receipt.quiet) haptic("confirm");
    onSaved(action);
    let undoing = false;
    snackbar.show({
      message,
      action: undo
        ? {
            label: COMPTES_COPY.undo,
            onPress: async () => {
              if (undoing) return;
              undoing = true;
              try {
                const problem = receipt.undoProblem?.();
                if (problem) {
                  snackbar.show({ message: problem });
                  return;
                }
                await runOn(store, undo);
              } catch (e) {
                snackbar.show({ message: writeErrorMessage(e) });
              }
            },
          }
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
type PendingChoice = { id: Id; action: PendingAction };

/** Use the same command and the same undo on the front slip and its sheet.
 * A concurrent confirmation returns the existing transaction with no writes.
 * Neither that confirmation nor a repeated ignore is ours to undo. */
export function usePendingTransfer(
  onSaved?: PendingSaved,
  shown?: { title: string; amount: string },
) {
  const save = useAccountSave<PendingChoice>(
    async (store, { id, action }) => {
      const b = accountsBundle(store.state, { today: deviceToday() });
      const review = pendingReview(b, id, newId());
      if (
        !review ||
        (shown &&
          (shown.title !== review.title || shown.amount !== review.amount))
      )
        return null;
      const choice = review[action];
      const result = await store.run(choice.command);
      if ("error" in result)
        throw new ApiError(400, result.error, result.message);
      if (!result.writes.length) return null;
      return {
        message: choice.saved,
        undo: choice.undo,
        quiet: action === "ignore",
      };
    },
    ({ id, action }) => onSaved?.(id, action),
  );
  return {
    busy: save.busy?.id ?? null,
    error: save.error
      ? { ...save.error.action, message: save.error.message }
      : null,
    submit: (id: Id, action: PendingAction) => save.submit({ id, action }),
    retry: save.retry,
    isBusy: save.isBusy,
  };
}
