import {
  ACCOUNTS_COPY,
  type Cents,
  type ComptesSelection,
  comptesPage,
  COMPTES_COPY as copy,
  type Id,
  type LocalStore,
  potTrial,
} from "@pocket/shared";
import { deviceToday } from "@/data/today";
import { saveWithUndo } from "./account-sheet-save";

export type DetailAction =
  | { kind: "monthly"; lineId: Id; amount: Cents }
  | { kind: "visibility"; starred: boolean }
  | { kind: "archive" };

/** A press may outlive the snapshot that offered it. Re-read everything
 * including line membership, target month, Home limits and undo amount. */
export async function saveDetail(
  store: LocalStore,
  subject: ComptesSelection,
  action: DetailAction,
) {
  const today = deviceToday();
  const { id } = subject;
  const {
    input,
    view: { detail },
  } = comptesPage(store.state, today, subject);
  if (!detail || detail.kind === "gone") return null;
  if (action.kind === "monthly") {
    if (detail.kind !== "pot" || detail.pot.editor?.lineId !== action.lineId)
      return null;
    const trial = potTrial(input, today, id, action.amount);
    const change = trial?.editor?.change;
    const { lineId, amount } = action;
    if (!change || change.save.body.amount !== amount) return null;
    const committed = await saveWithUndo(store, change.save, {
      message: change.saved,
      undo: change.undo,
    });
    // The monthly editor also checks the active account, pot and unique line.
    function stillSaved() {
      if (!committed || committed.undoProblem?.()) return false;
      const current = comptesPage(store.state, deviceToday(), subject).view
        .detail;
      return (
        current?.kind === "pot" &&
        current.pot.editor?.lineId === lineId &&
        current.pot.editor.amount === amount
      );
    }
    if (!committed || !stillSaved()) return null;
    return {
      ...committed,
      undoProblem: () => (stillSaved() ? null : copy.changedLine),
    };
  }
  if (action.kind === "visibility") {
    const visibility = detail.kind === "account" ? detail.visibility : null;
    if (!visibility || visibility.command.body.starred !== action.starred)
      return null;
    return saveWithUndo(store, visibility.command, {
      message: visibility.message,
      undo: visibility.undo,
      quiet: true,
    });
  }
  if (subject.kind === "account") {
    return saveWithUndo(
      store,
      { type: "account.archive", id },
      {
        message: ACCOUNTS_COPY.accountArchived,
        undo: { type: "account.unarchive", id },
        quiet: true,
      },
    );
  }
  return saveWithUndo(
    store,
    { type: "pot.archive", id },
    {
      message: copy.potArchived,
      undo: { type: "pot.unarchive", id },
      quiet: true,
    },
  );
}
