// Setup's multi-call saves (steps 2 and 4), with the API passed in so tests
// can make a call fail partway. Each save can be pressed again after a
// failure: new rows carry an id chosen once by the client, and the save first
// reads what the server already holds, so a retry finishes the job instead of
// creating a second copy (a lost response included).
import {
  type AccountKind,
  type ApiClient,
  type Cents,
  type Id,
  type IsoDate,
  newId,
} from "@pocket/shared";
import { LOANS_GROUP } from "@/ui/plan/group-style";
import type { LineBody } from "@/ui/plan/line-form";
import type { GroupItem } from "./setup-steps";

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
    } else if (current && !item.locked) {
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
 * new loan's bill line in _Prêts_ (the group made with the first loan). Each
 * write is skipped when the server already holds its row, so a retry after a
 * failure finishes what the first press started.
 */
export async function saveAccount(
  api: AccountsApi,
  save: AccountSave,
): Promise<void> {
  const loan = save.kind === "loan";
  let accountId: Id;
  if (save.account) {
    accountId = save.account.id;
    await api.accountsPatch({
      params: { id: accountId },
      body: { name: save.name, startingBalance: save.balance },
    });
  } else {
    accountId = save.ids.account;
    const { accounts } = await api.accountsList();
    if (!accounts.some((a) => a.id === accountId)) {
      await api.accountsCreate({
        body: {
          id: accountId,
          name: save.name,
          kind: save.kind,
          startingBalance: save.balance,
          startingDate: save.today,
        },
      });
    }
  }
  if (!loan && save.isDefault && accountId !== save.defaultAccountId) {
    await api.settingsPatch({ body: { defaultAccountId: accountId } });
  }
  if (loan && !save.account && save.loanLine) {
    const { groups } = await api.groupsList();
    const group =
      groups.find((g) => g.id === save.ids.group) ??
      groups.find((g) => g.name === LOANS_GROUP.name) ??
      (await api.groupsCreate({
        body: { id: save.ids.group, ...LOANS_GROUP },
      }));
    const line = save.loanLine(group.id);
    if (!line) return;
    const { lines } = await api.linesList();
    if (!lines.some((l) => l.id === save.ids.line)) {
      await api.linesCreate({
        body: { ...line, id: save.ids.line, loanAccountId: accountId },
      });
    }
  }
}
