"use client";

import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { RowFades } from "@/ui/system/row-fades";
import { type PlanParams, planScreenData } from "./plan-data";
import { PlanScreen } from "./plan-screen";
import { PlanSkeleton } from "./plan-skeleton";

/** Plan from the local store: the skeleton until it can be read. */
export function PlanRoute({ params }: { params: PlanParams }) {
  const today = useLocalToday();
  const { month, all, archived, line, group, kind, pot, from, panel, source } =
    params;
  const data = useLoadedBundle(
    (state) =>
      planScreenData(state, {
        today,
        params: {
          month,
          all,
          archived,
          line,
          group,
          kind,
          pot,
          from,
          panel,
          source,
        },
      }),
    [today, month, all, archived, line, group, kind, pot, from, panel, source],
  );
  if (!data) return <PlanSkeleton />;
  return (
    // Selecting a line changes no figure of the plan.
    <SettlingAmounts scope={JSON.stringify([data.month, all, archived])}>
      <RowFades
        scope={JSON.stringify([
          data.month,
          all,
          archived,
          line,
          group,
          kind,
          pot,
          from,
          panel,
          source,
        ])}
        rows='[role="option"], [data-total]'
      >
        <PlanScreen {...data} />
      </RowFades>
    </SettlingAmounts>
  );
}
