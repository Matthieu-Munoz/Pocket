// _Début du mois_ on an account's form (owner round 3, design §4; accounts.md
// § Account form): the select's choices and its live sentence, once for both
// apps. Every string is in docs/design/09-content.md. Pure.
import type { AccountMonthStart } from "../domain/accounts";
import type { MonthClose } from "../domain/months";
import { type MonthKey, parseMonthKey } from "../domain/primitives";
import {
  accountRules,
  changeAccountStart,
  firstRuleMonth,
} from "../engine/account-months";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { capitalize, monthName, spokenRange } from "../format/dates";

export const ACCOUNT_MONTH_COPY = {
  label: "Début du mois",
  asBudget: "Comme le budget",
} as const;

/** _Comme le budget_'s value in the select; a day's is its number. */
const AS_BUDGET = "budget";

/** _Comme le budget_, _Le 1er du mois_, _Le 2_ … _Le 31_. */
export const ACCOUNT_START_OPTIONS: readonly {
  value: string;
  label: string;
}[] = [
  { value: AS_BUDGET, label: ACCOUNT_MONTH_COPY.asBudget },
  ...Array.from({ length: 31 }, (_, i) => ({
    value: String(i + 1),
    label: i === 0 ? "Le 1er du mois" : `Le ${i + 1}`,
  })),
];

/** The choice an account's setting stands on: its latest entry's. */
export function accountStartChoice(monthStart: AccountMonthStart[]): string {
  const latest = [...monthStart]
    .sort((a, b) => (a.fromMonth < b.fromMonth ? -1 : 1))
    .at(-1);
  return String(latest?.startDay ?? AS_BUDGET);
}

/** A choice as `account.monthStart` takes it: null for _Comme le budget_. */
export function accountStartDayOf(choice: string): number | null {
  return choice === AS_BUDGET ? null : Number(choice);
}

/** The months closed and not reopened, as `changeAccountStart` takes them. */
export function liveClosedMonths(
  closes: readonly Pick<MonthClose, "month" | "reopenedAt">[],
): ReadonlySet<MonthKey> {
  return new Set(
    closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
  );
}

/**
 * The sentence under the select, for the day picked: the first month, from
 * the one today is in for the account, whose dates change (_Décembre ira du
 * 2 décembre au 1er janvier._), read from what `changeAccountStart` would
 * store. No date changes: that month as it is (_Décembre va du 5 décembre au
 * 4 janvier._). The month before, when it is still open, ends where this one
 * starts: the sentence doesn't name it.
 */
export function accountMonthSentence(
  input: Parameters<typeof changeAccountStart>[0],
): string {
  const { monthStart, base, today } = input;
  const before = accountRules({ monthStart }, base);
  const next = changeAccountStart(input);
  const after = accountRules({ monthStart: next }, base);
  let current = budgetMonthOf(today, before);
  if (current < firstRuleMonth(base)) current = firstRuleMonth(base);
  const changed = firstChange(current, before, after);
  const month = changed ?? current;
  const verb = changed === null ? "va" : "ira";
  const range = spokenRange(budgetMonthRange(month, after));
  return `${capitalize(monthName(parseMonthKey(month)[1], "long"))} ${verb} ${range}.`;
}

/** The first month from `from` whose dates differ, or null. */
function firstChange(
  from: MonthKey,
  before: MonthStartRule[],
  after: MonthStartRule[],
): MonthKey | null {
  if (before === after) return null;
  // Past the last rule, a day shows within two months (the 31st in février).
  const last = [...before, ...after].reduce<MonthKey>(
    (latest, r) => (r.fromMonth > latest ? r.fromMonth : latest),
    from,
  );
  for (let k = from; k <= addMonths(last, 2); k = addMonths(k, 1)) {
    const a = budgetMonthRange(k, before);
    const b = budgetMonthRange(k, after);
    if (a.start !== b.start || a.end !== b.end) return k;
  }
  return null;
}
