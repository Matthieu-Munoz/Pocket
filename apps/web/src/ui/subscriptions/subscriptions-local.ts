// Abonnements from the browser's store (local-first plan, Task WT1): the
// shared `subscriptionsBundle` as the screen's view and each subscription's
// usual amount (what load-subscriptions.ts built from the services). Pure.
import type { SubscriptionsBundle } from "@pocket/shared";
import {
  type SubscriptionsView,
  subscriptionsView,
} from "./subscriptions-view";

export type SubscriptionsData = {
  view: SubscriptionsView;
  /** Each subscription's usual amount in cents, by line id. */
  amounts: Record<string, number>;
};

export function subscriptionsDataFrom(
  bundle: SubscriptionsBundle,
): SubscriptionsData {
  if (bundle.kind === "none") return { view: { kind: "none" }, amounts: {} };
  const { month, response, groups, overrides } = bundle;
  return {
    view: subscriptionsView(response, {
      month,
      current: month,
      groups,
      overrides,
    }),
    amounts: Object.fromEntries(response.lines.map((l) => [l.id, l.amount])),
  };
}
