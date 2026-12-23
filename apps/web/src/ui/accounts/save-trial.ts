// _Garder_ on a pot's monthly amount, stepped or typed: checked against the
// line as it is at the press, with an undo that never writes over a later one.
import {
  ApiError,
  accountUndoCheck,
  comptesPage,
  COMPTES_COPY as copy,
  type Id,
  type IsoDate,
  type LocalState,
  potTrial,
} from "@pocket/shared";

const conflict = (message: string) => new ApiError(409, "conflict", message);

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
