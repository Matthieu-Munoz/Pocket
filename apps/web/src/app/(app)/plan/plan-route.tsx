"use client";

import type { ComponentProps } from "react";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { addressOf } from "@/ui/pocket/address";
import { useTidyAddress } from "@/ui/pocket/use-tidy-address";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { RowFades } from "@/ui/system/row-fades";
import { LineSaid } from "./line-said";
import { type PlanParams, planScreenData } from "./plan-data";
import { PlanScreen } from "./plan-screen";
import { PlanSkeleton } from "./plan-skeleton";

const NOTHING = { current: undefined };

/** Plan from the local store: the skeleton until it can be read. */
export function PlanRoute({
  params,
  arrival = true,
  before = NOTHING,
}: {
  params: PlanParams;
  /** The page came on screen with these, rather than moved to them. */
  arrival?: boolean;
  before?: ComponentProps<typeof LineSaid>["before"];
}) {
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
  // An id that isn't of this plan opens nothing: it leaves the address.
  const unknown = data && line && line !== "new" && !data.selection;
  useTidyAddress(
    unknown
      ? {
          href: addressOf("/plan", [
            ["month", month],
            ["all", all],
            ["archived", archived],
          ]),
        }
      : null,
  );
  if (!data) return <PlanSkeleton />;
  const { selection } = data;
  return (
    // Selecting a line changes no figure of the plan.
    <SettlingAmounts scope={JSON.stringify([data.month, all, archived])}>
      <RowFades
        own
        scope={JSON.stringify([data.month, all, archived])}
        // The detail's rows are its own; a folded group's aren't drawn.
        rows=":is([data-plan-list], [data-plan-archives]) :is([role='option'], [data-row]):not([inert] *)"
      >
        <PlanScreen {...data} />
        <LineSaid
          line={
            selection?.kind === "line"
              ? selection.line.id
              : (selection?.kind ?? null)
          }
          arrival={arrival}
          before={before}
        />
      </RowFades>
    </SettlingAmounts>
  );
}
