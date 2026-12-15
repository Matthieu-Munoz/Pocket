// Abonnements from the browser's store (local-first plan, Task WT1): the
// shared `subscriptionsBundle` as the screen's view. Pure.
import type { SubscriptionsBundle } from "@pocket/shared";
import {
  type SubscriptionsView,
  subscriptionsView,
} from "./subscriptions-view";

export function subscriptionsViewFrom(
  bundle: SubscriptionsBundle,
): SubscriptionsView {
  if (bundle.kind === "none") return { kind: "none" };
  const { month, response, groups, overrides, calendar } = bundle;
  return subscriptionsView(response, {
    month,
    current: month,
    groups,
    overrides,
    calendar,
  });
}
