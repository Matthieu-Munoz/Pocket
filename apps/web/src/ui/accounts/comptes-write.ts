import {
  ApiError,
  accountUndoCheck,
  type CommandInput,
  comptesPage,
  COMPTES_COPY as copy,
  type Id,
  type IsoDate,
  type LocalState,
  potTrial,
} from "@pocket/shared";
import { useLatestStore } from "@/lib/latest-store";
import { useRecordRevision } from "@/local/react";
import { ownChange } from "@/ui/pocket/own-change";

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
    command: Extract<
      CommandInput,
      { type: "account.archive" | "pot.archive" | "transfer.delete" }
    >,
    message: string,
  ) =>
    ownChange(async () => {
      const result = await latest().run(command);
      if ("error" in result)
        throw new ApiError(409, result.error, result.message);
      requireWrite(result, message);
    }, revision);
}

type Patch = { type: "line.patch"; id: Id; body: { amount: number } };

export async function saveTrial(
  state: () => LocalState,
  today: IsoDate,
  pot: Id,
  line: Id,
  amount: number,
  run: (command: Patch) => Promise<unknown>,
) {
  function editor() {
    const { input } = comptesPage(state(), today);
    const detail = potTrial(input, today, pot, amount)?.editor;
    if (!detail || detail.lineId !== line) throw conflict(copy.goneLine);
    return detail;
  }
  const patch = editor().change;
  if (!patch) throw conflict(copy.changedLine);
  await run(patch.save);
  const guarded = accountUndoCheck(state(), patch.undo);
  function check() {
    const next = state().record("line", line);
    if (
      guarded(state()) ||
      next?.data?.amount !== amount ||
      next.data.potId !== pot ||
      next.data.archivedAt
    )
      throw conflict(copy.changedLine);
    editor();
  }
  check();
  return {
    message: patch.saved,
    undo: async () => {
      check();
      await run({ ...patch.undo, ...guarded.guard });
    },
  };
}
