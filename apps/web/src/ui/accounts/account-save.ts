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
} from "@pocket/shared";
import {
  type AccountSave,
  type SetupStore,
  saveAccount,
} from "@/app/setup/setup-writes";

export type AccountFormSave = Omit<AccountSave, "account" | "balance"> & {
  /** The stored account when editing one, as the dialog opened on it. */
  account: Pick<Account, "id" | "name"> | null;
  /** A new account's balance today. */
  balance: Cents | null;
  /** _Début du mois_ as picked, null for _Comme le budget_; undefined when it wasn't touched. */
  startDay: number | null | undefined;
};

export async function saveAccountForm(
  store: SetupStore,
  save: AccountFormSave,
): Promise<void> {
  const { account, startDay } = save;
  const { run } = store;
  const id = account?.id ?? save.ids.account;
  const current = store.state().get("account", id);
  if ((account && !current) || current?.archivedAt) {
    throw new ApiError(409, "conflict", COMPTES_COPY.goneAccount);
  }
  const defaultAccountId =
    store.state().all("settings")[0]?.defaultAccountId ?? null;
  // A new account can already be visible after only the first write.
  // Keep the setup writer for changed fields and a loan’s linked bill.
  const storedCreation =
    save.kind !== "loan" &&
    current?.name === save.name &&
    current.startingBalance === save.balance;
  if (account || storedCreation) {
    if (account && save.name !== account.name && current?.name !== save.name) {
      await run({
        type: "account.patch",
        id: account.id,
        body: { name: save.name },
      });
    }
    if (
      save.isDefault &&
      id !== save.defaultAccountId &&
      id !== defaultAccountId
    ) {
      await run({
        type: "settings.patch",
        body: { defaultAccountId: id },
      });
    }
  } else if (save.balance !== null) {
    await saveAccount(store, {
      ...save,
      defaultAccountId,
      account: null,
      balance: save.balance,
    });
  }
  if (save.kind === "loan" || startDay === undefined) return;
  // As it is now: an earlier press may have stored it, or another device.
  const stored = store.state().get("account", id)?.monthStart ?? [];
  if (accountStartDayOf(accountStartChoice(stored)) === startDay) return;
  await run({ type: "account.monthStart", id, body: { startDay } });
}
