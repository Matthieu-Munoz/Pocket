// The two forecast pages share the Plan tab and read the local store offline.
import { useLocalSearchParams } from "expo-router";
import { AheadScreen } from "@/ui/ahead/AheadScreen";
import { planViewOf } from "@/ui/ahead/PlanViewSegment";
import { PlanScreen } from "@/ui/plan/PlanScreen";
import { SubscriptionsScreen } from "@/ui/subscriptions/SubscriptionsScreen";

export default function PlanTab() {
  const { view, projection } = useLocalSearchParams<{
    view?: string;
    projection?: string;
  }>();
  if (view === "subscriptions") return <SubscriptionsScreen tab />;
  return planViewOf(view) === "ahead" ? (
    <AheadScreen key={projection} projection={projection} />
  ) : (
    <PlanScreen />
  );
}
