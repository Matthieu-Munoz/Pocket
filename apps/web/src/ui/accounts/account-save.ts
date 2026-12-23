// _Enregistrer_ on Comptes' account dialog (accounts.md § Account form): the
// account's own changes (or its creation, `saveAccount`), then its _Début du
// mois_ when the choice changed (owner round 3, design §4). Each step can be
// pressed again after a failure: the next press keeps the steps already
// stored, including the default account and the day.
import {
  type Account,
  ApiError,
  accountStartChoice,
  accountStartDayOf,
  type Cents,
  COMPTES_COPY,
  type Id,
  type Pot,
} from "@pocket/shared";
import {
  type AccountSave,
  type SetupStore,
  saveAccount,
  saveLoanLine,
} from "@/app/setup/setup-writes";

export type AccountFormSave = Omit<AccountSave, "account" | "balance"> & {
  /** The stored account when editing one, as the dialog opened on it. */
  account: Pick<Account, "id" | "name" | "kind"> | null;
  /** A new account's balance today. */
  balance: Cents | null;
  /** _Début du mois_ as picked, null for _Comme le budget_; undefined when it wasn't touched. */
  startDay: number | null | undefined;
};

function activeAccount(
  current: Account | null | undefined,
  ...kinds: Account["kind"][]
) {
  if (!current || current.archivedAt || !kinds.includes(current.kind)) {
    throw new ApiError(409, "conflict", COMPTES_COPY.goneAccount);
  }
  return current;
}

export async function saveAccountForm(
  store: SetupStore,
  save: AccountFormSave,
): Promise<void> {
  const { account, startDay } = save;
  const { run } = store;
  const id = account?.id ?? save.ids.account;
  const current = store.state().get("account", id);
  // Its type can be put right (AC-73): the old one, or the new one written by
  // an earlier press.
  if (account || current)
    activeAccount(current, save.kind, account?.kind ?? save.kind);
  // A new account can already be visible after only the first write.
  // Keep the setup writer for changed fields and a loan’s linked bill.
  const storedCreation =
    save.kind !== "loan" &&
    current?.name === save.name &&
    current.startingBalance === save.balance;
  if (account) {
    const body = {
      ...(save.name !== account.name &&
        current?.name !== save.name && { name: save.name }),
      ...(save.kind !== account.kind &&
        current?.kind !== save.kind && { kind: save.kind }),
    };
    if (Object.keys(body).length > 0)
      await run({ type: "account.patch", id: account.id, body });
    if (save.kind === "loan" && save.loanLine)
      await saveLoanLine(store, account.id, save);
  } else if (!storedCreation && save.balance !== null) {
    await saveAccount(store, {
      ...save,
      // Check the account is still active before each subsequent write.
      isDefault: false,
      account: null,
      balance: save.balance,
    });
  }
  const latest = () =>
    activeAccount(store.state().get("account", id), save.kind);
  let saved = latest();
  if (save.kind === "loan") return;
  if (
    save.isDefault &&
    id !== save.defaultAccountId &&
    id !== store.state().all("settings")[0]?.defaultAccountId
  ) {
    await run({ type: "settings.patch", body: { defaultAccountId: id } });
    saved = latest();
  }
  if (
    startDay !== undefined &&
    accountStartDayOf(accountStartChoice(saved.monthStart)) !== startDay
  ) {
    await run({ type: "account.monthStart", id, body: { startDay } });
    latest();
  }
}

/** Recheck the selected account and pot together, just before dispatch.
 * A retry keeps its original id and cannot move an already created pot. */
export async function savePotForm(
  store: SetupStore,
  save: {
    id: Id;
    accountId: Id;
    /** Only a new pot has an editable opening balance. */
    startingBalance: Cents | null;
    fields: Pick<Pot, "name" | "icon" | "targetAmount" | "targetMonth">;
  },
) {
  const { id, accountId, startingBalance, fields } = save;
  const state = store.state();
  activeAccount(state.get("account", accountId), "savings");
  const pot = state.get("pot", id);
  if (!pot && startingBalance !== null) {
    await store.run({
      type: "pot.create",
      body: { id, accountId, startingBalance, ...fields },
    });
    return;
  }
  if (!pot || pot.archivedAt || pot.accountId !== accountId) {
    throw new ApiError(409, "conflict", COMPTES_COPY.gonePot);
  }
  if (
    pot.name === fields.name &&
    pot.icon === fields.icon &&
    pot.targetAmount === fields.targetAmount &&
    pot.targetMonth === fields.targetMonth &&
    (startingBalance === null || pot.startingBalance === startingBalance)
  )
    return;
  const body =
    startingBalance === null ? fields : { ...fields, startingBalance };
  await store.run({ type: "pot.patch", id, body });
}
