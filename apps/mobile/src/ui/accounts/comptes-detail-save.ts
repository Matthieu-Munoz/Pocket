import {
  ACCOUNTS_COPY,
  ApiError,
  type Cents,
  type CommandInput,
  type ComptesSelection,
  comptesPage,
  COMPTES_COPY as copy,
  type Id,
  type LocalStore,
  potTrial,
} from "@pocket/shared";
import { deviceToday } from "@/data/today";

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
  async function written(command: CommandInput) {
    const result = await store.run(command);
    if ("error" in result)
      throw new ApiError(400, result.error, result.message);
    return result.writes.length > 0;
  }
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
    if (
      !change ||
      change.save.body.amount !== action.amount ||
      !(await written(change.save))
    )
      return null;
    // The local commit or a merge can notify subscribers before run resolves.
    const pot = store.state.get("pot", id);
    const line = store.state.get("line", action.lineId);
    if (
      !pot ||
      pot.archivedAt ||
      store.state.get("account", pot.accountId)?.archivedAt !== null ||
      !line ||
      line.archivedAt ||
      line.potId !== id ||
      line.kind !== "savings" ||
      line.frequency !== "monthly"
    )
      return null;
    return { message: change.saved, undo: change.undo };
  }
  if (action.kind === "visibility") {
    const visibility = detail.kind === "account" ? detail.visibility : null;
    if (
      !visibility ||
      visibility.command.body.starred !== action.starred ||
      !(await written(visibility.command))
    )
      return null;
    return { message: visibility.message, undo: visibility.undo, quiet: true };
  }
  if (subject.kind === "account") {
    if (!(await written({ type: "account.archive", id }))) return null;
    return {
      message: ACCOUNTS_COPY.accountArchived,
      undo: { type: "account.unarchive" as const, id },
      quiet: true,
    };
  }
  if (!(await written({ type: "pot.archive", id }))) return null;
  return {
    message: copy.potArchived,
    undo: { type: "pot.unarchive" as const, id },
    quiet: true,
  };
}
