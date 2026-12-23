// Local Plan reading. The board owns margin, sections and the horizon.
// The older view still supplies the group order for management actions
// and the occurrence, carry and override used when editing a specific line.
import {
  budgetMonthOf,
  type Id,
  type IsoDate,
  idSchema,
  type LocalState,
  lineKindSchema,
  type MonthKey,
  type MonthStartRule,
  monthInputWithRules,
  monthKeySchema,
  monthOf,
  planBoard,
  planBundle,
  savingsLinePrefill,
  settingsResponseOf,
} from "@pocket/shared";
import { buildPlanView } from "@/ui/plan/plan-view";
import type { PlanScreenProps, PlanSelection } from "./plan-screen";

/** /plan's query: `?month=`, `?all=1`, `?archived=1`, `?line=<id>|new&group=<id>&from=<id>`. */
export type PlanParams = {
  month?: string;
  all?: string;
  archived?: string;
  line?: string;
  group?: string;
  kind?: string;
  pot?: string;
  /** _Dupliquer_: the line a new one starts from. */
  from?: string;
  panel?: string;
  source?: string;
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
  const input = monthInputWithRules(state, data.rules, month);
  const board = planBoard(input, today);
  const view = buildPlanView({
    month,
    current: data.current,
    ctx: data.ctx,
    showNotStarted,
    close: data.close,
    transactions: input.transactions,
  });

  let selection: PlanSelection = null;
  if (params.line === "new") {
    const groupId = idSchema.safeParse(params.group);
    const group =
      data.groups.find((g) => groupId.success && g.id === groupId.data) ??
      data.groups[0];
    const savings = savingsLinePrefill(data, params);
    const from = idSchema.safeParse(params.from).data;
    const copied = from && data.lines.find((l) => l.id === from);
    if (savings) selection = { kind: "new", groupId: savings.groupId, savings };
    else if (group)
      selection = {
        kind: "new",
        groupId: group.id,
        ...(copied ? { from: copied } : null),
      };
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
    board,
    input: board.closed
      ? monthInputWithRules(state, data.rules, data.current)
      : input,
    newKind: lineKindSchema.safeParse(params.kind).data,
    panel: params.panel,
    source: params.source,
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
