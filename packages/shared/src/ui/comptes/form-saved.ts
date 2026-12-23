// What an account, pot or loan form says once it has saved, and how
// _Annuler_ takes it back (actions round, AC-74 and AC-76). Read just after
// the save, from the state it left.
import { accountDeletion, potDeletion } from "../../commands/removals";
import type { CommandInput } from "../../commands/types";
import type { Account } from "../../domain/accounts";
import type { Pot } from "../../domain/pots";
import type { Id } from "../../domain/primitives";
import type { LocalState } from "../../local/types";
import { settingsOf } from "../../views/support";
import { COMPTES_COPY as copy } from "./copy";
import { accountUndoCheck } from "./undo";

type FormSave = {
  /** The default account before the save. */
  previousDefault: Id | null;
  /** The bill line and its group, had the form made them. */
  made?: { line: Id; group: Id };
} & (
  | {
      kind: "account" | "loan";
      id: Id;
      /** As it was; null: the form created it. */
      before: Pick<Account, "name" | "kind"> | null;
    }
  | {
      kind: "pot";
      id: Id;
      before: Pick<
        Pot,
        "name" | "icon" | "targetAmount" | "targetMonth"
      > | null;
    }
);

const ADDED = {
  account: copy.accountAdded,
  pot: copy.potAdded,
  loan: copy.loanAdded,
};

export function formSaved(state: LocalState, save: FormSave) {
  const { kind, id, before, previousDefault, made } = save;
  const pot = kind === "pot";
  const check = accountUndoCheck(state, {
    type: pot ? "pot.patch" : "account.patch",
    id,
  });
  const line = made && state.record("line", made.line)?.hlc;
  const problem = (latest: LocalState): string | null => {
    const changed = check(latest);
    if (changed) return changed;
    if (made && latest.record("line", made.line)?.hlc !== line)
      return copy.changedRecord;
    if (before) return null;
    if (pot) {
      if (
        latest
          .all("transaction")
          .some((t) => t.potId === id || t.toPotId === id)
      )
        return copy.changedRecord;
      // Its starting money is set aside first; anything else that holds the
      // pot is said before that, or it would stay behind, emptied.
      const own = latest.get("pot", id);
      if (!own) return null;
      const deletion = potDeletion(latest, id, own.startingBalance);
      return deletion?.allowed === false ? deletion.message : null;
    }
    // The default and its own line go first: only its operations hold it.
    const deletion = accountDeletion(latest, id);
    return deletion?.allowed === false &&
      (deletion.reason === "operations" || deletion.reason === "pots")
      ? deletion.message
      : null;
  };
  /** In their order; from the state at the press. */
  const commands = (latest: LocalState): CommandInput[] => {
    const all: CommandInput[] = [];
    if (made && latest.get("line", made.line)) {
      all.push({ type: "line.delete", id: made.line });
      const others = latest
        .all("line")
        .some((l) => l.groupId === made.group && l.id !== made.line);
      if (latest.get("group", made.group) && !others)
        all.push({ type: "group.delete", id: made.group });
    }
    if (previousDefault && previousDefault !== id && !pot) {
      if (settingsOf(latest)?.defaultAccountId === id)
        all.push({
          type: "settings.patch",
          body: { defaultAccountId: previousDefault },
        });
    }
    if (save.kind === "pot") {
      if (save.before)
        all.push({ type: "pot.patch", id, body: { ...save.before } });
      else
        all.push(
          // Only an empty pot can go: its money is back in _Sans poche_.
          { type: "pot.patch", id, body: { startingBalance: 0 } },
          { type: "pot.delete", id },
        );
    } else if (save.before)
      all.push({ type: "account.patch", id, body: { ...save.before } });
    else all.push({ type: "account.delete", id });
    return all;
  };
  return {
    message: before
      ? kind === "account"
        ? copy.accountEdited
        : copy.potEdited
      : ADDED[kind],
    problem,
    commands,
  };
}
