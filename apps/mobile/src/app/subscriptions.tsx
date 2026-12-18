// Abonnements is a view of the Plan tab (`/plan?view=subscriptions`, with
// the dock; audit AP-18, RC26). This route only keeps an old link or a deep
// link working: it hands over to the tab view.
import { Redirect } from "expo-router";
import { SUBSCRIPTIONS_ROUTE } from "@/ui/subscriptions/row-tap";

export default function SubscriptionsRoute() {
  return <Redirect href={SUBSCRIPTIONS_ROUTE} />;
}
