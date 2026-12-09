// What Abonnements shows on the phone (subscriptions.md), from the cache, so
// it reads offline: the engine's totals over the 12 months from today's
// budget month, the rows and their wording from @pocket/shared
// (`subscriptionRows`, `subscriptionTotalsView`, `subscriptionsNote`), the
// same the web shows. Pure.
import {
  budgetMonthOf,
  type Cents,
  type Group,
  type IsoDate,
  type Line,
  type LineOverride,
  type MonthStartRule,
  SUBSCRIPTIONS_COPY,
  type SubscriptionRow,
  type SubscriptionTotalsView,
  subscriptionRows,
  subscriptionsNote,
  subscriptionTotals,
  subscriptionTotalsView,
} from "@pocket/shared";
import { rulesOrDefault } from "../plan/plan-data";

export type SubscriptionItem = {
  row: SubscriptionRow;
  /** The usual amount, for the pencil figure. */
  cents: Cents;
  /** The line's group, for its avatar. */
  group: Group | null;
};

export type SubscriptionsView =
  | { kind: "none" }
  | {
      kind: "list";
      totals: SubscriptionTotalsView;
      items: SubscriptionItem[];
      /** _Calculé sur les 12 prochains mois_; the phone shows `withEnds`. */
      note: { text: string; withEnds: string } | null;
      footer: string;
    };

export type SubscriptionsSource = {
  rules: MonthStartRule[];
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
};

/** The page for today's budget month (the server's `GET subscriptions`, computed here). */
export function subscriptionsView(
  data: SubscriptionsSource,
  today: IsoDate,
): SubscriptionsView {
  const rules = rulesOrDefault(data.rules, today);
  const month = budgetMonthOf(today, rules);
  const rows = subscriptionRows(data.lines, month, {
    current: month,
    overrides: data.overrides,
  });
  if (rows.length === 0) return { kind: "none" };
  const totals = subscriptionTotals(data.lines, month, {
    rules,
    groups: data.groups,
    lines: data.lines,
    overrides: data.overrides,
    transactions: [],
    carried: [],
    pendingTransfers: [],
    pots: [],
    accounts: [],
    closes: [],
  });
  const lines = new Map<string, Line>(data.lines.map((l) => [l.id, l]));
  const groups = new Map<string, Group>(data.groups.map((g) => [g.id, g]));
  return {
    kind: "list",
    totals: subscriptionTotalsView(totals, rows.length),
    items: rows.map((row) => {
      const line = lines.get(row.lineId);
      return {
        row,
        cents: line?.amount ?? 0,
        group: (line && groups.get(line.groupId)) ?? null,
      };
    }),
    note: subscriptionsNote(data.lines, month, { current: month }),
    footer: SUBSCRIPTIONS_COPY.footer,
  };
}
