// Setup's multi-command saves (steps 2 and 4), on the local store, passed in
// so tests can make a command fail partway. Each save can be pressed again
// after a failure: new rows carry an id chosen once by the client, and the
// save first reads what the store already holds, so a retry finishes the job
// instead of creating a second copy (an answer lost with its leader tab
// included). A row the store already holds is patched with the values as
// they are now: the sheet stays open after a failure, and an edit made
// before the retry is saved too.
import {
  type AccountKind,
  ApiError,
  type Cents,
  COMPTES_COPY,
  type CommandInput,
  type Id,
  type IsoDate,
  type Line,
  type LocalState,
  newId,
  setupAccountRemoval,
} from "@pocket/shared";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { LOANS_GROUP } from "@/ui/plan/group-style";
import type { LineBody } from "@/ui/plan/line-form";
import type { Run } from "@/ui/plan/local-data";
import type { GroupItem } from "./setup-steps";

/** The store a save writes through: its commands, and its records as they are now. */
export type SetupStore = { run: Run; state: () => LocalState };

/**
 * Gives each new group its id, once: the step keeps the result in state, so
 * pressing _Continuer_ again creates the same groups, not new ones.
 */
export function withGroupIds(items: readonly GroupItem[]): GroupItem[] {
  return items.map((item) =>
    item.id === null ? { ...item, id: newId() } : item,
  );
}

/**
 * Step 4's _Continuer_: creates, updates and removes groups to match the
 * list, against the groups the server holds now (items need their ids:
 * `withGroupIds`).
 */
export async function saveGroupItems(
  { run, state }: SetupStore,
  items: readonly GroupItem[],
): Promise<void> {
  const stored = new Map(
    state()
      .all("group")
      .map((g) => [g.id, g]),
  );
  let order = 0;
  for (const item of items) {
    const id = item.id;
    if (id === null) throw new Error("Group item without an id");
    const current = stored.get(id);
    const { look } = item;
    if (item.checked) {
      const sortOrder = order++;
      if (!current) {
        await run({ type: "group.create", body: { id, ...look, sortOrder } });
      } else if (
        current.name !== look.name ||
        current.icon !== look.icon ||
        current.color !== look.color ||
        current.sortOrder !== sortOrder
      ) {
        await run({ type: "group.patch", id, body: { ...look, sortOrder } });
      }
    } else if (current && item.usedBy === 0) {
      await run({ type: "group.delete", id });
    }
  }
}

// ---- step 2: an account sheet ----

/** What step 2's sheet saves. */
export type AccountSave = {
  /**
   * The ids a new account, its _Prêts_ group and its bill line take, chosen
   * once when the sheet opens: pressing _Enregistrer_ again reuses them.
   */
  ids: { account: Id; group: Id; line: Id };
  /** The stored account when editing one. */
  account: { id: Id } | null;
  name: string;
  kind: AccountKind;
  balance: Cents;
  today: IsoDate;
  /** _Compte par défaut_ is on (not for a loan). */
  isDefault: boolean;
  defaultAccountId: Id | null;
  /** A new loan's bill line in the given group; null: no line. */
  loanLine: ((groupId: Id) => LineBody | null) | null;
};

/**
 * _Enregistrer_ in step 2's sheet: the account, the default account, and a
 * new loan's bill line in _Prêts_ (the group made with the first loan). A row
 * the server already holds from an earlier press is patched with the sheet's
 * values, so a retry after a failure finishes what the first press started
 * and keeps what was changed in between. A loan line stored by an earlier
 * press goes when _Mensualité_ has been emptied since.
 */
export async function saveAccount(
  store: SetupStore,
  save: AccountSave,
): Promise<void> {
  const { run, state } = store;
  const loan = save.kind === "loan";
  const fields = { name: save.name, startingBalance: save.balance };
  let accountId: Id;
  if (save.account) {
    accountId = save.account.id;
    await run({ type: "account.patch", id: accountId, body: fields });
  } else {
    const id = save.ids.account;
    accountId = id;
    await createOrPatch({
      id,
      list: async () => state().all("account"),
      create: () =>
        run({
          type: "account.create",
          body: { id, ...fields, kind: save.kind, startingDate: save.today },
        }),
      patch: () => run({ type: "account.patch", id, body: fields }),
    });
  }
  if (!loan && save.isDefault && accountId !== save.defaultAccountId) {
    await run({
      type: "settings.patch",
      body: { defaultAccountId: accountId },
    });
  }
  if (!loan || save.account) return;
  await saveLoanLine(store, accountId, save);
}

/**
 * A loan's bill line in _Prêts_, made with the loan or added to it later
 * (_Ajouter la mensualité_, Comptes). Pressed again, it patches its own row.
 */
export async function saveLoanLine(
  store: SetupStore,
  accountId: Id,
  save: Pick<AccountSave, "ids" | "loanLine">,
): Promise<void> {
  const { run, state } = store;
  const lineId = save.ids.line;
  const line = save.loanLine
    ? save.loanLine(await loansGroupId(store, save.ids.group))
    : null;
  if (line) {
    const body = { ...line, loanAccountId: accountId };
    await createOrPatch({
      id: lineId,
      list: async () => state().all("line"),
      create: () => run({ type: "line.create", body: { ...body, id: lineId } }),
      patch: () => run({ type: "line.patch", id: lineId, body }),
    });
  } else if (state().get("line", lineId)) {
    await run({ type: "line.delete", id: lineId });
  }
}

/** _Prêts_: the group this sheet made, the one setup made before, or a new one. */
async function loansGroupId({ run, state }: SetupStore, id: Id): Promise<Id> {
  const groups = state().all("group");
  const group =
    groups.find((g) => g.id === id) ??
    groups.find((g) => g.name === LOANS_GROUP.name && g.archivedAt === null) ??
    (await run({ type: "group.create", body: { id, ...LOANS_GROUP } }));
  return group.id;
}

// ---- steps 2, 3 and 5: a row added by mistake ----

/** _Supprimer_ on an account or a loan, with its bill line. The answer is its undo. */
export async function removeAccount(
  { run, state }: SetupStore,
  id: Id,
): Promise<() => Promise<void>> {
  const removal = setupAccountRemoval(state(), id);
  if (!removal || removal.blocked)
    throw new ApiError(
      409,
      "conflict",
      removal?.blocked ?? COMPTES_COPY.goneAccount,
    );
  const all = async (commands: readonly CommandInput[]) => {
    for (const command of commands) await run(command);
  };
  await all(removal.commands);
  return () => all(removal.undo);
}

/** _Supprimer_ on a line: gone with its months. The answer is its undo, the same line back in its place. */
export async function removeLine(
  { run, state }: SetupStore,
  line: Line,
): Promise<() => Promise<void>> {
  const months = state()
    .all("lineOverride")
    .filter((o) => o.lineId === line.id);
  await run({ type: "line.delete", id: line.id });
  return async () => {
    const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...body } = line;
    await run({ type: "line.create", body });
    for (const { month, amount } of months) {
      await run({
        type: "lineOverride.put",
        lineId: line.id,
        month,
        body: { amount },
      });
    }
  };
}

/** _Supprimer_ on a pot: archived, its money back in _Sans poche_. The answer is its undo. */
export async function removePot(
  { run }: SetupStore,
  id: Id,
): Promise<() => Promise<unknown>> {
  await run({ type: "pot.archive", id });
  return () => run({ type: "pot.unarchive", id });
}
