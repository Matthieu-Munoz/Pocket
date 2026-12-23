import {
  ApiError,
  accountUndoCheck,
  type CommandInput,
  COMPTES_COPY as copy,
  type Id,
  type LocalState,
} from "@pocket/shared";
import { useCallback } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { NoLeaderError } from "@/local";
import { useRecordRevision } from "@/local/react";
import { type Run, useRun } from "@/ui/plan/local-data";
import { ownChange } from "@/ui/pocket/own-change";
import { useSnackbar } from "@/ui/system/snackbar";
import type { Removal } from "./subject-menu";

const conflict = (message: string) => new ApiError(409, "conflict", message);
export function requireWrite(
  outcome: { writes: readonly unknown[] },
  message: string,
) {
  if (!outcome.writes.length) throw conflict(message);
}

/** Idempotent commands may answer with another device's earlier success.
 * Only our own write can offer a corresponding undo or move a slip. */
export function useRequiredWrite() {
  const latest = useLatestStore();
  const revision = useRecordRevision();
  return (
    command: Removal["save"] | { type: "transfer.delete"; id: Id },
    message: string,
  ) =>
    ownChange(async () => {
      const result = await latest().run(command);
      if ("error" in result)
        throw new ApiError(409, result.error, result.message);
      requireWrite(result, message);
    }, revision);
}

type Undo = Extract<
  CommandInput,
  { type: Parameters<typeof accountUndoCheck>[1]["type"] }
> & { id: Id };

/** The store as it is at a press, once a write it waited for has landed. */
export function useLatestState() {
  const latest = useLatestStore();
  return useCallback(() => {
    const { state } = latest();
    if (!state) throw new NoLeaderError();
    return state;
  }, [latest]);
}

/** _Annuler_ on a write just made: refused once its record has changed. */
export function guardedUndo(state: LocalState, undo: Undo, run: Run) {
  const { guard } = accountUndoCheck(state, undo);
  return () => run({ ...undo, ...guard });
}

/** Says what a write did. Its _Annuler_ says why when it can't. */
export function useSaid() {
  const bar = useSnackbar();
  const run = useRun();
  const state = useLatestState();
  return (message: string, undo: Undo | (() => Promise<unknown>)) => {
    const back =
      typeof undo === "function" ? undo : guardedUndo(state(), undo, run);
    bar.show(message, {
      label: copy.undo,
      onAction: async () => {
        try {
          await back();
        } catch (e) {
          bar.show(apiErrorMessage(e));
        }
      },
    });
  };
}
