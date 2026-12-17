// What /plan renders, from the local store (local-first plan, Task WP1):
// `planBundle` (the shapes `load-plan.ts` read from the services) and
// `buildPlanView`, unchanged; the month, the line in the detail pane and
// the list's options from the URL. Pure.
import {
  budgetMonthOf,
  type Id,
  type IsoDate,
  idSchema,
  type LocalState,
  type MonthKey,
  type MonthStartRule,
  monthInputWithRules,
  monthKeySchema,
  monthOf,
  planBundle,
  savingsLinePrefill,
  settingsResponseOf,
} from "@pocket/shared";
import { buildPlanView } from "@/ui/plan/plan-view";
import type { PlanScreenProps, PlanSelection } from "./plan-screen";

/** /plan's query: `?month=`, `?all=1`, `?archived=1`, `?line=<id>|new&group=<id>`. */
export type PlanParams = {
  month?: string;
  all?: string;
  archived?: string;
  line?: string;
  group?: string;
  kind?: string;
  pot?: string;
};

/** The budget month today falls in (calendar months before step 1). */
function currentMonth(state: LocalState, today: IsoDate): MonthKey {
  const stored = settingsResponseOf(state).rules;
  const rules: MonthStartRule[] =
    stored.length > 0 ? stored : [{ fromMonth: monthOf(today), startDay: 1 }];
  return budgetMonthOf(today, rules);
}

export function planScreenData(
  state: LocalState,
  { today, params }: { today: IsoDate; params: PlanParams },
): PlanScreenProps {
  const parsed = monthKeySchema.safeParse(params.month);
  const month = parsed.success ? parsed.data : currentMonth(state, today);
  const data = planBundle(state, { today, month });
  const showNotStarted = params.all === "1";
  const view = buildPlanView({
    month,
    current: data.current,
    ctx: data.ctx,
    showNotStarted,
    close: data.close,
    transactions: monthInputWithRules(state, data.rules, month).transactions,
  });

  let selection: PlanSelection = null;
  if (params.line === "new") {
    const groupId = idSchema.safeParse(params.group);
    const group =
      data.groups.find((g) => groupId.success && g.id === groupId.data) ??
      data.groups[0];
    const savings = savingsLinePrefill(data, params);
    if (savings) selection = { kind: "new", groupId: savings.groupId, savings };
    else if (group) selection = { kind: "new", groupId: group.id };
  } else if (params.line) {
    const id = idSchema.safeParse(params.line);
    const line = id.success
      ? [...data.lines, ...data.archivedLines].find((l) => l.id === id.data)
      : undefined;
    if (line) {
      selection = {
        kind: "line",
        line,
        transactionCount: lineOperations(state, line.id as Id),
      };
    }
  }

  return {
    month,
    current: data.current,
    today: data.today,
    min: data.min,
    max: data.max,
    rules: data.rules,
    closedMonths: data.closedMonths,
    lateChange: data.lateChanges[month] ?? null,
    view,
    showNotStarted,
    archivedView: params.archived === "1",
    groups: data.groups,
    archivedGroups: data.archivedGroups,
    lines: data.lines,
    archivedLines: data.archivedLines,
    overrides: data.overrides,
    accounts: data.accounts,
    calendarAccounts: data.ctx.accounts,
    pots: data.pots,
    instalmentTransactions: data.instalmentTransactions,
    defaultAccountId: data.settings.defaultAccountId,
    setupStep: data.settings.setupDoneAt
      ? null
      : (data.settings.setupStep ?? "start-day"),
    selection,
    countOperations: (lineId) => lineOperations(state, lineId),
  };
}

/** A line's live operations: the delete dialog's _Ses 46 opérations…_. */
export function lineOperations(state: LocalState, lineId: Id): number {
  return state.all("transaction").filter((t) => t.lineId === lineId).length;
}
