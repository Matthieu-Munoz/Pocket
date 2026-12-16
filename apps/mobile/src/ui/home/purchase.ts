// _Tester un achat_ (home.md § Testing a purchase) over the phone's store:
// today's budget month, whichever month or tab is shown, and the purchase
// already made as a transaction. Pure, but for what Home tells the chrome.
import {
  type Cents,
  homeBundle,
  homeObjects,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthKey,
  type MonthStartRule,
  type PurchaseInput,
  type TransactionUpsert,
} from "@pocket/shared";
import { sessionStore } from "../session-store";

/** The month Home shows: the sheet opens on _En janvier_ there. */
export const homeMonth = sessionStore<MonthKey | null>(null);
/** Home shows its empty state: no Add there. */
export const beforeSetup = sessionStore(false);

/** Whether there is a budget to test a purchase on. */
export const hasBudget = (state: LocalState): boolean =>
  (state.all("settings")[0]?.setupDoneAt ?? null) !== null;

export type PurchaseData = {
  input: PurchaseInput;
  rules: MonthStartRule[];
  /** Where the money would come from: the main account, else the first. */
  accountId: Id | null;
};

export function purchaseData(
  state: LocalState,
  today: IsoDate,
): PurchaseData | null {
  const home = homeBundle(state, { today });
  if (home.kind !== "month") return null;
  const { forecast } = home.summary.figures;
  return {
    input: homeObjects(state, home, forecast).purchase,
    rules: home.rules,
    accountId: home.defaultAccountId ?? home.accounts[0]?.id ?? null,
  };
}

/** _C’est déjà acheté_: today, from the main account, hors plan. */
export function boughtBody(
  amount: Cents,
  date: IsoDate,
  accountId: Id,
): TransactionUpsert {
  return {
    type: "expense",
    amount,
    date,
    accountId,
    countsFor: null,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
  };
}
