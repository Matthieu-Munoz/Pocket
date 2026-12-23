import {
  ApiError,
  accountUndoCheck,
  type CommandInput,
  COMPTES_COPY as copy,
  formSaved,
  type Id,
  type LocalState,
} from "@pocket/shared";
import { useCallback } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLatestStore, useOptionalLatestStore } from "@/lib/latest-store";
import { useRecordRevision } from "@/local/react";
import { type Run, useRun, useStoreWriter } from "@/ui/plan/local-data";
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
export function useLatestState(): () => LocalState {
  const latest = useOptionalLatestStore();
  const { state } = useStoreWriter();
  return useCallback(() => latest()?.state ?? state(), [latest, state]);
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

/** What a form saved, as it closes. Its _Annuler_ puts the values back, or
 * takes out what it made, unless something has used it since. */
export function useFormSaid() {
  const bar = useSnackbar();
  const run = useRun();
  const state = useLatestState();
  const said = useSaid();
  return (save: Parameters<typeof formSaved>[1], undoable = true) => {
    const { message, problem, commands } = formSaved(state(), save);
    if (!undoable) return bar.show(message);
    said(message, async () => {
      const refused = problem(state());
      if (refused) throw conflict(refused);
      for (const command of commands(state())) await run(command);
    });
  };
}

/** _Désarchiver_ done: _Annuler_ archives the same again, last first. */
export function useRestored() {
  const run = useRun();
  const state = useLatestState();
  const said = useSaid();
  return (steps: readonly { kind: "account" | "pot"; id: Id }[]) => {
    const back = steps
      .map(({ kind, id }) => {
        const { guard } = accountUndoCheck(state(), {
          type: `${kind}.unarchive`,
          id,
        });
        return () => run({ type: `${kind}.archive`, id, ...guard });
      })
      .reverse();
    said(
      steps.some((s) => s.kind === "account")
        ? copy.accountRestored
        : copy.potEdited,
      async () => {
        for (const step of back) await step();
      },
    );
  };
}
