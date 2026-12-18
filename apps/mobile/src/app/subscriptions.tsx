// Abonnements is a view of the Plan tab (`/plan?view=subscriptions`, with
// the dock; audit AP-18, RC26). This route only keeps an old link or a deep
// link working: it hands over to the tab view, `from` included.
import { Redirect, useLocalSearchParams } from "expo-router";
import { subscriptionsRoute } from "@/ui/subscriptions/row-tap";

export default function SubscriptionsRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <Redirect href={subscriptionsRoute(from ?? null)} />;
}
