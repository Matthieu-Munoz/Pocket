import {
  ACCOUNTS_COPY,
  ApiError,
  type Cents,
  type ComptesSelection,
  type ComptesSubject,
  comptesMenu,
  comptesPage,
  COMPTES_COPY as copy,
  deleteChoice,
  type Id,
  type LocalStore,
  loanRemoval,
  potTrial,
} from "@pocket/shared";
import { deviceToday } from "@/data/today";
import { saveWithUndo } from "./account-sheet-save";

export type DetailAction =
  | { kind: "monthly"; lineId: Id; amount: Cents }
  | { kind: "visibility"; starred: boolean }
  | { kind: "archive" | "delete" }
  /** _Monter_ or _Descendre_, by its word: the places are read again. */
  | { kind: "move"; label: string }
  /** The payment tried on a loan's panel. */
  | { kind: "keepPayment"; lineId: Id; amount: Cents };

/** The page a subject's menu and saves are read from. */
export function subjectPage(store: LocalStore, { kind, id }: ComptesSubject) {
  return comptesPage(
    store.state,
    deviceToday(),
    kind === "account" || kind === "pot" ? { kind, id } : undefined,
  );
}

/** A press may outlive the snapshot that offered it. Re-read everything
 * including line membership, target month, Home limits and undo amount. */
export async function saveDetail(
  store: LocalStore,
  subject: ComptesSubject,
  action: DetailAction,
) {
  const today = deviceToday();
  const { kind, id } = subject;
  const page = subjectPage(store, subject);
  if (action.kind === "move") {
    const item = comptesMenu(store.state, page, subject)
      ?.flat()
      .find((i) => i.label === action.label);
    if (item?.action.kind !== "move") return null;
    let moved = null;
    for (const command of item.action.writes)
      moved =
        (await saveWithUndo(store, command, {
          message: null,
          undo: null,
          quiet: true,
        })) ?? moved;
    return moved;
  }
  if (action.kind === "keepPayment") {
    const row = page.view.debts?.rows.find(
      (r) => r.kind === "loan" && r.id === id && r.lineId === action.lineId,
    );
    const keep = row?.trials.find((t) => t.payment === action.amount)?.keep;
    if (!keep) return null;
    return saveWithUndo(store, keep.save, {
      message: keep.saved,
      undo: keep.undo,
    });
  }
  if (kind === "loan" || kind === "instalment") {
    const choice =
      kind === "loan" && action.kind === "delete"
        ? loanRemoval(store.state, page.bundle, id)
        : null;
    return (
      choice &&
      saveWithUndo(store, choice.save, {
        message: choice.saved,
        undo: choice.undo,
      })
    );
  }
  const {
    input,
    view: { detail },
  } = page;
  if (!detail || detail.kind === "gone") return null;
  const selection: ComptesSelection = { kind, id };
  if (action.kind === "delete") {
    const choice = deleteChoice(store.state, page.bundle, kind, id);
    if (!choice) return null;
    if (choice.blocked) throw new ApiError(409, "conflict", choice.blocked);
    return saveWithUndo(store, choice.save, {
      message: choice.saved,
      undo: choice.undo,
    });
  }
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
      const current = comptesPage(store.state, deviceToday(), selection).view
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
  if (kind === "account") {
    return saveWithUndo(
      store,
      { type: "account.archive", id },
      {
        message: ACCOUNTS_COPY.accountArchived,
        undo: { type: "account.unarchive", id },
      },
    );
  }
  return saveWithUndo(
    store,
    { type: "pot.archive", id },
    {
      message: copy.potArchived,
      undo: { type: "pot.unarchive", id },
    },
  );
}
