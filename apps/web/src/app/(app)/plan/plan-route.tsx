"use client";

import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { type PlanParams, planScreenData } from "./plan-data";
import { PlanScreen } from "./plan-screen";
import { PlanSkeleton } from "./plan-skeleton";

/** Plan from the local store: the skeleton until it can be read. */
export function PlanRoute({ params }: { params: PlanParams }) {
  const today = useLocalToday();
  const { month, all, archived, line, group } = params;
  const data = useLoadedBundle(
    (state) =>
      planScreenData(state, {
        today,
        params: { month, all, archived, line, group },
      }),
    [today, month, all, archived, line, group],
  );
  if (!data) return <PlanSkeleton />;
  return <PlanScreen {...data} />;
}
