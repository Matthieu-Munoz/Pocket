// _Enregistrer_ on Comptes' account dialog (accounts.md § Account form): the
// account's own changes (or its creation, `saveAccount`), then its _Début du
// mois_ when the choice changed (owner round 3, design §4). Each step can be
// pressed again after a failure: a name already stored writes the same name,
// a day already set writes nothing.
import {
  type Account,
  accountStartChoice,
  accountStartDayOf,
  type Cents,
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
  if (account) {
    if (save.name !== account.name) {
      await run({
        type: "account.patch",
        id: account.id,
        body: { name: save.name },
      });
    }
    if (save.isDefault && account.id !== save.defaultAccountId) {
      await run({
        type: "settings.patch",
        body: { defaultAccountId: account.id },
      });
    }
  } else if (save.balance !== null) {
    await saveAccount(store, { ...save, account: null, balance: save.balance });
  }
  if (save.kind === "loan" || startDay === undefined) return;
  const id = account?.id ?? save.ids.account;
  // As it is now: an earlier press may have stored it, or another device.
  const stored = store.state().get("account", id)?.monthStart ?? [];
  if (accountStartDayOf(accountStartChoice(stored)) === startDay) return;
  await run({ type: "account.monthStart", id, body: { startDay } });
}
