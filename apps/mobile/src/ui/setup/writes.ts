// Mirrors apps/web/src/app/setup/setup-writes.ts.
// Setup's multi-call saves (steps 2 and 4), with the API passed in so tests
// can make a call fail partway. Each save can be pressed again after a
// failure: new rows carry an id chosen once by the client, and the save first
// reads what the server already holds, so a retry finishes the job instead of
// creating a second copy (a lost response included). A row the server already
// holds is patched with the values as they are now: the sheet stays open after
// a failure, and an edit made before the retry is saved too.
import {
  type AccountKind,
  type ApiClient,
  ApiError,
  type Cents,
  COMPTES_COPY,
  type CommandInput,
  type Id,
  type IsoDate,
  type Line,
  type LineOverride,
  type LocalState,
  newId,
  setupAccountRemoval,
} from "@pocket/shared";
import { createOrPatch } from "../plan/create-or-patch";
import { LOANS_GROUP } from "../plan/group-style";
import type { LineBody } from "../plan/line-form";
import { recreateLineBody } from "../plan/plan-actions";
import type { GroupItem } from "./steps";

export type GroupsApi = Pick<
  ApiClient,
  "groupsList" | "groupsCreate" | "groupsPatch" | "groupsDelete"
>;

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
  api: GroupsApi,
  items: readonly GroupItem[],
): Promise<void> {
  const { groups } = await api.groupsList();
  const stored = new Map(groups.map((g) => [g.id, g]));
  let order = 0;
  for (const item of items) {
    const id = item.id;
    if (id === null) throw new Error("Group item without an id");
    const current = stored.get(id);
    const { look } = item;
    if (item.checked) {
      const sortOrder = order++;
      if (!current) {
        await api.groupsCreate({ body: { id, ...look, sortOrder } });
      } else if (
        current.name !== look.name ||
        current.icon !== look.icon ||
        current.color !== look.color ||
        current.sortOrder !== sortOrder
      ) {
        await api.groupsPatch({ params: { id }, body: { ...look, sortOrder } });
      }
    } else if (current && item.usedBy === 0) {
      await api.groupsDelete({ params: { id } });
    }
  }
}

// ---- step 2: an account sheet ----

export type AccountsApi = Pick<
  ApiClient,
  | "accountsList"
  | "accountsCreate"
  | "accountsPatch"
  | "settingsPatch"
  | "groupsList"
  | "groupsCreate"
  | "linesList"
  | "linesCreate"
  | "linesPatch"
  | "linesDelete"
>;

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
  api: AccountsApi,
  save: AccountSave,
): Promise<void> {
  const loan = save.kind === "loan";
  const fields = { name: save.name, startingBalance: save.balance };
  let accountId: Id;
  if (save.account) {
    accountId = save.account.id;
    await api.accountsPatch({ params: { id: accountId }, body: fields });
  } else {
    const id = save.ids.account;
    accountId = id;
    await createOrPatch({
      id,
      list: async () => (await api.accountsList()).accounts,
      create: () =>
        api.accountsCreate({
          body: { id, ...fields, kind: save.kind, startingDate: save.today },
        }),
      patch: () => api.accountsPatch({ params: { id }, body: fields }),
    });
  }
  if (!loan && save.isDefault && accountId !== save.defaultAccountId) {
    await api.settingsPatch({ body: { defaultAccountId: accountId } });
  }
  if (!loan || save.account) return;
  const lineId = save.ids.line;
  const line = save.loanLine
    ? save.loanLine(await loansGroupId(api, save.ids.group))
    : null;
  if (line) {
    const body = { ...line, loanAccountId: accountId };
    await createOrPatch({
      id: lineId,
      list: async () => (await api.linesList()).lines,
      create: () => api.linesCreate({ body: { ...body, id: lineId } }),
      patch: () => api.linesPatch({ params: { id: lineId }, body }),
    });
  } else {
    const { lines } = await api.linesList();
    if (lines.some((l) => l.id === lineId)) {
      await api.linesDelete({ params: { id: lineId } });
    }
  }
}

/** _Prêts_: the group this sheet made, the one setup made before, or a new one. */
export async function loansGroupId(
  api: Pick<AccountsApi, "groupsList" | "groupsCreate">,
  id: Id,
): Promise<Id> {
  const { groups } = await api.groupsList();
  const group =
    groups.find((g) => g.id === id) ??
    groups.find((g) => g.name === LOANS_GROUP.name && g.archivedAt === null) ??
    (await api.groupsCreate({ body: { id, ...LOANS_GROUP } }));
  return group.id;
}

// ---- steps 2, 3 and 5: a row added by mistake ----

/** The store's state and a write on it, for a removal of several commands. */
type SetupStore = {
  run: (command: CommandInput) => Promise<unknown>;
  state: () => LocalState;
};

/**
 * _Supprimer_ on an account or a loan, with its payment's line. The answer is
 * its undo. One that can't go throws why.
 */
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

/**
 * _Supprimer_ on a line: gone with its months. The answer is its undo, the
 * same line back in its place. `overrides`: every line's, as stored now.
 */
export async function removeLine(
  api: Pick<ApiClient, "linesDelete" | "linesCreate" | "lineOverridesPut">,
  line: Line,
  overrides: readonly LineOverride[],
): Promise<() => Promise<void>> {
  const params = { id: line.id };
  const months = overrides.filter((o) => o.lineId === line.id);
  await api.linesDelete({ params });
  return async () => {
    await api.linesCreate({ body: recreateLineBody(line) });
    for (const { month, amount } of months) {
      await api.lineOverridesPut({
        params: { id: line.id, month },
        body: { amount },
      });
    }
  };
}

/** _Supprimer_ on a pot: archived, its money back in _Sans poche_. The answer is its undo. */
export async function removePot(
  api: Pick<ApiClient, "potsArchive" | "potsUnarchive">,
  id: Id,
): Promise<() => Promise<unknown>> {
  await api.potsArchive({ params: { id } });
  return () => api.potsUnarchive({ params: { id } });
}
