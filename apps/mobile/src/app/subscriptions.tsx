// Abonnements (subscriptions.md § Routes): `/subscriptions`, pushed from
// Plan's `autorenew` and from the line editor's _Voir tous les abonnements_
// (`?from=<lineId>`: that line's row goes back to the editor below).
import { useLocalSearchParams } from "expo-router";
import { SubscriptionsScreen } from "@/ui/subscriptions/SubscriptionsScreen";

export default function SubscriptionsRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <SubscriptionsScreen from={from} />;
}
