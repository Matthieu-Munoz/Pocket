// What the web's Abonnements page shows (subscriptions.md), from `GET
// subscriptions` (listSubscriptions) and the month's overrides. The wording
// is @pocket/shared's (`subscriptionRows`, `subscriptionTotalsView`,
// `subscriptionsNote`, SUBSCRIPTIONS_COPY), so Android says the same. Pure.
import {
  type CalendarContext,
  type Group,
  type IsoDate,
  type LineOverride,
  type MonthKey,
  SUBSCRIPTIONS_COPY,
  type SubscriptionRow,
  type SubscriptionsResponse,
  type SubscriptionTotalsView,
  subscriptionRows,
  subscriptionsNote,
  subscriptionTotalsView,
} from "@pocket/shared";

export type SubscriptionItem = {
  row: SubscriptionRow;
  /** The line's group, for its avatar (null if it can't be found). */
  group: Group | null;
};

export type SubscriptionsView =
  | { kind: "none" }
  | {
      kind: "list";
      totals: SubscriptionTotalsView;
      items: SubscriptionItem[];
      /** _Calculé sur les 12 prochains mois_ (and each end, at phone width). */
      note: { text: string; withEnds: string } | null;
      footer: string;
    };

/**
 * The page for today's budget month. `null` (no plan yet: setup hasn't set a
 * start day) and an empty list are the none state.
 */
export function subscriptionsView(
  response: SubscriptionsResponse | null,
  args: {
    month: MonthKey;
    current: MonthKey;
    today?: IsoDate;
    groups: readonly Group[];
    overrides: readonly LineOverride[];
    /** What each line's own month is read from. */
    calendar: CalendarContext;
  },
): SubscriptionsView {
  if (!response) return { kind: "none" };
  const { month, current } = args;
  const ctx = {
    ...args.calendar,
    current,
    today: args.today,
    overrides: [...args.overrides],
  };
  const rows = subscriptionRows(response.lines, month, ctx);
  if (rows.length === 0) return { kind: "none" };
  const groupOf = new Map<string, string>(
    response.lines.map((l) => [l.id, l.groupId]),
  );
  const groups = new Map<string, Group>(args.groups.map((g) => [g.id, g]));
  return {
    kind: "list",
    totals: subscriptionTotalsView(response, rows.length),
    items: rows.map((row) => ({
      row,
      group: groups.get(groupOf.get(row.lineId) ?? "") ?? null,
    })),
    note: subscriptionsNote(response.lines, month, ctx),
    footer: SUBSCRIPTIONS_COPY.footer,
  };
}
