// Add's data from the local state: what `load-add.ts` reads, the same
// shapes (last month's and this month's rows, the recent ones for the
// suggestions, the month's input, the row being edited). Pure.
import type { AccountWithBalance } from "../api/accounts";
import type { PotWithBalance } from "../api/pots";
import type { Group } from "../domain/groups";
import type { Line, LineOverride } from "../domain/lines";
import { addDays, type Id, type IsoDate, monthOf } from "../domain/primitives";
import type { Tag, Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import {
  addMonths,
  budgetMonthOf,
  type MonthStartRule,
} from "../engine/calendar";
import type { MonthInput } from "../engine/types";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import {
  allPendingTransfersOf,
  getTransactionOf,
  listAccountsOf,
  listGroupsOf,
  listLinesOf,
  listPotsOf,
  listTagsOf,
  settingsResponseOf,
  transactionsDatedSinceOf,
  transactionsForMonthsOf,
} from "./services";

/** How far back Add's suggestions look (`WINDOW_DAYS` in load-add.ts). */
export const ADD_WINDOW_DAYS = 180;

export type AddBundle = {
  today: IsoDate;
  rules: MonthStartRule[];
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  /** Every pending transfer, done and deleted ones too. */
  pendingTransfers: PendingTransfer[];
  defaultAccountId: Id | null;
  tags: Tag[];
  /** Last month's and this month's rows, soft-deleted ones too. */
  months: Transaction[];
  /** Dated within the window, for the suggestions. */
  recent: Transaction[];
  monthInput: MonthInput;
  /** The row being edited, null when unknown; undefined when adding. */
  edit: Transaction | null | undefined;
  /** _Rembourser_: the purchase paid back, as `edit`; undefined when none is asked. */
  refundOf: Transaction | null | undefined;
};

export function addBundle(
  state: LocalState,
  options: Parameters<typeof addBundleOnce>[1],
): AddBundle {
  return inReadScope(state, () => addBundleOnce(state, options));
}

// addBundle, outside its read scope.
function addBundleOnce(
  state: LocalState,
  { today, editId, refundId }: { today: IsoDate; editId?: Id; refundId?: Id },
): AddBundle {
  const { settings, rules: stored } = settingsResponseOf(state);
  const rules: MonthStartRule[] =
    stored.length > 0 ? stored : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current = budgetMonthOf(today, rules);
  const active = listLinesOf(state);
  const archived = listLinesOf(state, { archived: true });
  return {
    today,
    rules,
    groups: [
      ...listGroupsOf(state),
      ...listGroupsOf(state, { archived: true }),
    ],
    lines: [...active.lines, ...archived.lines],
    overrides: [...active.overrides, ...archived.overrides],
    accounts: [
      ...listAccountsOf(state),
      ...listAccountsOf(state, { archived: true }),
    ],
    pots: listPotsOf(state),
    pendingTransfers: allPendingTransfersOf(state),
    defaultAccountId: settings.defaultAccountId,
    tags: listTagsOf(state),
    months: transactionsForMonthsOf(
      state,
      [addMonths(current, -1), current],
      rules,
    ),
    recent: transactionsDatedSinceOf(state, addDays(today, -ADD_WINDOW_DAYS)),
    monthInput: monthInputWithRules(state, rules, current),
    edit: editId ? getTransactionOf(state, editId) : undefined,
    refundOf: refundId ? getTransactionOf(state, refundId) : undefined,
  };
}
