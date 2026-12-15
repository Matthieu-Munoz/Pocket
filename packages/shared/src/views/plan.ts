// Plan's data from the local state: what `load-plan.ts` reads (`loadPlanData`
// and `loadPlanMonth`), the same shapes, `carried` included: the entries
// carried into the month, which its rollover rows add to their planned
// amount. Pure.
import type { AccountWithBalance } from "../api/accounts";
import type { PotWithBalance } from "../api/pots";
import type { Group } from "../domain/groups";
import type { Line, LineOverride } from "../domain/lines";
import type { CarriedEntry, MonthClose } from "../domain/months";
import { type IsoDate, type MonthKey, monthOf } from "../domain/primitives";
import type { Settings } from "../domain/settings";
import type { Transaction } from "../domain/transactions";
import {
  addMonths,
  budgetMonthOf,
  type MonthStartRule,
} from "../engine/calendar";
import type { PlanContext } from "../engine/types";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import { activeClose } from "./rows";
import {
  listAccountsOf,
  listCarriedIntoOf,
  listGroupsOf,
  listLinesOf,
  listMonthsOf,
  listPotsOf,
  settingsResponseOf,
  transactionsOnInstalmentLinesOf,
} from "./services";

/** `loadPlanData`'s stored world for Plan and setup. */
export type PlanData = {
  today: IsoDate;
  settings: Settings;
  closedMonths: MonthKey[];
  /** _Modifié après clôture_ under the month strip, by closed month. */
  lateChanges: Partial<Record<MonthKey, Cents>>;
  /** The stored rules, or calendar months from today's before step 1. */
  rules: MonthStartRule[];
  hasRules: boolean;
  current: MonthKey;
  /** Month switcher range: the first month to 12 months ahead. */
  min: MonthKey;
  max: MonthKey;
  groups: Group[];
  archivedGroups: Group[];
  lines: Line[];
  archivedLines: Line[];
  overrides: LineOverride[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  instalmentTransactions: Transaction[];
};

export type PlanBundle = PlanData & {
  month: MonthKey;
  /** A closed month's live close (planned amounts from its snapshot), null when open. */
  close: MonthClose | null;
  /** The entries carried into the month, open or closed. */
  carried: CarriedEntry[];
  /** What `buildPlanView` plans from (`planContext` with `carried`). */
  ctx: PlanContext;
};

/** `loadPlanData` over the local state. */
export function planData(state: LocalState, today: IsoDate): PlanData {
  const { settings, rules: stored } = settingsResponseOf(state);
  const rules: MonthStartRule[] =
    stored.length > 0 ? stored : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current = budgetMonthOf(today, rules);
  const infos =
    stored.length > 0 ? (listMonthsOf(state, today)?.months ?? []) : [];
  const closedMonths = infos
    .filter((m) => m.status === "closed")
    .map((m) => m.month);
  const lateChanges: Partial<Record<MonthKey, Cents>> = {};
  for (const m of infos) {
    if (m.status === "closed" && m.lateChange)
      lateChanges[m.month] = m.lateChange;
  }
  const active = listLinesOf(state);
  const archived = listLinesOf(state, { archived: true });
  const first = stored[0]?.fromMonth;
  return {
    today,
    settings,
    closedMonths,
    lateChanges,
    rules,
    hasRules: stored.length > 0,
    current,
    min: first && first < current ? first : current,
    max: addMonths(current, 12),
    groups: listGroupsOf(state),
    archivedGroups: listGroupsOf(state, { archived: true }),
    lines: active.lines,
    archivedLines: archived.lines,
    overrides: [...active.overrides, ...archived.overrides],
    accounts: listAccountsOf(state),
    pots: listPotsOf(state),
    instalmentTransactions: transactionsOnInstalmentLinesOf(state),
  };
}

export function planBundle(
  state: LocalState,
  options: Parameters<typeof planBundleOnce>[1],
): PlanBundle {
  return inReadScope(state, () => planBundleOnce(state, options));
}

// planBundle, outside its read scope.
function planBundleOnce(
  state: LocalState,
  { today, month }: { today: IsoDate; month: MonthKey },
): PlanBundle {
  const data = planData(state, today);
  const carried = data.hasRules ? listCarriedIntoOf(state, month) : [];
  const close =
    data.hasRules && data.closedMonths.includes(month)
      ? (activeClose(
          monthInputWithRules(state, data.rules, month).closes,
          month,
        ) ?? null)
      : null;
  return {
    ...data,
    month,
    close,
    carried,
    ctx: {
      rules: data.rules,
      groups: [...data.groups, ...data.archivedGroups],
      lines: [...data.lines, ...data.archivedLines],
      overrides: data.overrides,
      transactions: [],
      carried,
      pendingTransfers: [],
      pots: [],
      // Archived ones too: a line keeps its account's month.
      accounts: state.all("account"),
      closes: [],
    },
  };
}
