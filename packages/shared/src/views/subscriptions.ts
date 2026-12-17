// Abonnements' data from the local state: what `load-subscriptions.ts`
// reads (the service `listSubscriptions`, the groups and today's month's
// overrides), the same shapes. Pure.
import type { SubscriptionsResponse } from "../api/months";
import type { Group } from "../domain/groups";
import type { LineOverride } from "../domain/lines";
import type { IsoDate, MonthKey } from "../domain/primitives";
import type { CalendarContext } from "../engine/account-months";
import { budgetMonthOf } from "../engine/calendar";
import type { LocalState } from "../local/types";
import { inReadScope } from "./read-scope";
import { listGroupsOf, listLinesOf, subscriptionsOf } from "./services";
import { rulesOf } from "./support";

export type SubscriptionsBundle =
  | { kind: "none" }
  | {
      kind: "list";
      month: MonthKey;
      response: SubscriptionsResponse;
      groups: Group[];
      /** Today's month's overrides. */
      overrides: LineOverride[];
      paymentOverrides?: LineOverride[];
      /** What each line's own month is read from. */
      calendar: CalendarContext;
    };

export function subscriptionsBundle(
  state: LocalState,
  options: Parameters<typeof subscriptionsBundleOnce>[1],
): SubscriptionsBundle {
  return inReadScope(state, () => subscriptionsBundleOnce(state, options));
}

// subscriptionsBundle, outside its read scope.
function subscriptionsBundleOnce(
  state: LocalState,
  { today }: { today: IsoDate },
): SubscriptionsBundle {
  const rules = rulesOf(state);
  const response = subscriptionsOf(state, today);
  if (rules.length === 0 || !response) return { kind: "none" };
  const month = budgetMonthOf(today, rules);
  const paymentOverrides = listLinesOf(state).overrides;
  return {
    kind: "list",
    month,
    response,
    groups: [
      ...listGroupsOf(state),
      ...listGroupsOf(state, { archived: true }),
    ],
    paymentOverrides,
    overrides: paymentOverrides.filter((o) => o.month === month),
    calendar: { rules, accounts: state.all("account") },
  };
}
