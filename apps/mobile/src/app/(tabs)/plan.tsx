// The Plan tab's views: the lines, À venir, Abonnements and Rapports, each
// read from the local store offline. À venir and Abonnements are opened here
// from anywhere (Home, Comptes, the line editor), with the dock (RC26);
// Rapports from Plan's list (D14.2).
import { useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import { AheadScreen } from "@/ui/ahead/AheadScreen";
import { planViewOf } from "@/ui/ahead/PlanViewSegment";
import { usePlanVisit } from "@/ui/discover/plan-visit";
import { PlanScreen } from "@/ui/plan/PlanScreen";
import type { PlanPosition } from "@/ui/plan/plan-scroll";
import { ReportsScreen } from "@/ui/reports/ReportsScreen";
import { SubscriptionsScreen } from "@/ui/subscriptions/SubscriptionsScreen";

export default function PlanTab() {
  const position = useRef<PlanPosition["current"]>(null);
  const { view, projection, open } = useLocalSearchParams<{
    view?: string;
    projection?: string;
    open?: string;
  }>();
  const other = view === "subscriptions" || view === "reports";
  usePlanVisit(!other && planViewOf(view) === "lines");
  if (view === "subscriptions") return <SubscriptionsScreen open={open} />;
  if (view === "reports") return <ReportsScreen />;
  return planViewOf(view) === "ahead" ? (
    <AheadScreen key={projection} projection={projection} />
  ) : (
    <PlanScreen position={position} />
  );
}
