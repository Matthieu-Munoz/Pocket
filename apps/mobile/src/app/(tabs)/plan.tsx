// The Plan tab's three views: the lines, À venir and Abonnements, each read
// from the local store offline. À venir and Abonnements are opened here from
// anywhere (Home, Comptes, the line editor), with the dock (RC26).
import { useLocalSearchParams } from "expo-router";
import { AheadScreen } from "@/ui/ahead/AheadScreen";
import { planViewOf } from "@/ui/ahead/PlanViewSegment";
import { PlanScreen } from "@/ui/plan/PlanScreen";
import { SubscriptionsScreen } from "@/ui/subscriptions/SubscriptionsScreen";

export default function PlanTab() {
  const { view, projection, from } = useLocalSearchParams<{
    view?: string;
    projection?: string;
    from?: string;
  }>();
  if (view === "subscriptions") return <SubscriptionsScreen from={from} />;
  return planViewOf(view) === "ahead" ? (
    <AheadScreen key={projection} projection={projection} />
  ) : (
    <PlanScreen />
  );
}
