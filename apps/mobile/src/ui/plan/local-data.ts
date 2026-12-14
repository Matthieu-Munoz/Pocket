// The phone's data for Plan, setup and Comptes from the local store
// (local-first plan, Task RMP1): the shape the screens and their models read
// (`LocalData`, once the cached bootstrap with the queue applied), built from
// the store's state. Every month from the first budget month on is in the
// store, so nothing is ever fetched (no server summary, no _Disponible en
// ligne_); every write is a command (local-api.ts) and shows at once. Pure.
import {
  addMonths,
  budgetMonthOf,
  type IsoDate,
  type LocalState,
  listAccountsOf,
  listTagsOf,
  type MonthKey,
  type MonthStartRule,
  monthInputWithRules,
  monthOf,
  settingsResponseOf,
} from "@pocket/shared";
import type { LocalData } from "@/data/view";

/** The budget months from the first rule's to today's, oldest first. */
function monthsOf(rules: MonthStartRule[], today: IsoDate): MonthKey[] {
  if (rules.length === 0) return [];
  const [first] = rules.map((r) => r.fromMonth).sort();
  const current = budgetMonthOf(today, rules);
  const months: MonthKey[] = [];
  for (let m = first as MonthKey; m <= current; m = addMonths(m, 1))
    months.push(m);
  return months;
}

/**
 * `LocalData` over the store's state: every row (archived and soft-deleted
 * ones included, as the bootstrap gave them), balances from the store's own
 * history, carries with the late changes derived (design §5.3). `delivery`
 * and `failures` are empty: a write is in the store at once, and what isn't
 * sent yet is the relay sync's count (`useRelaySync`), not a row's.
 */
export function localDataOf(
  state: LocalState,
  today: IsoDate,
  now: string,
): LocalData {
  const { settings, rules } = settingsResponseOf(state);
  // Before setup's start day: calendar months, only to read the lists.
  const read: MonthStartRule[] =
    rules.length > 0 ? rules : [{ fromMonth: monthOf(today), startDay: 1 }];
  const input = monthInputWithRules(state, read, budgetMonthOf(today, read));
  return {
    today,
    serverTime: now,
    months: monthsOf(rules, today),
    settings,
    rules,
    accounts: [
      ...listAccountsOf(state),
      ...listAccountsOf(state, { archived: true }),
    ],
    pots: input.pots,
    groups: input.groups,
    lines: input.lines,
    overrides: input.overrides,
    transactions: input.transactions,
    tags: listTagsOf(state),
    pendingTransfers: input.pendingTransfers,
    carried: rules.length > 0 ? input.carried : [],
    closes: input.closes,
    checkIns: [...state.all("checkIn")],
    closedMonthEdits: [...state.all("closedMonthEdit")],
    delivery: {},
    failures: {},
  };
}
