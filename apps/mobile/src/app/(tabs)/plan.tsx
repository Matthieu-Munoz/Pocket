// The Plan tab (plan.md § Android layout: lines), read from the phone's
// cache so it opens offline. `?view=ahead` shows the _À venir_ segment
// (ahead.md § Android layout: coming months).
import { useLocalSearchParams } from "expo-router";
import { AheadScreen } from "@/ui/ahead/AheadScreen";
import { planViewOf } from "@/ui/ahead/PlanViewSegment";
import { PlanScreen } from "@/ui/plan/PlanScreen";

export default function PlanTab() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  return planViewOf(view) === "ahead" ? <AheadScreen /> : <PlanScreen />;
}
