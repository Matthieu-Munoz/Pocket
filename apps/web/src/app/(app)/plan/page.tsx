import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PlanRoute } from "./plan-route";
import { PlanSkeleton } from "./plan-skeleton";

export const metadata: Metadata = { title: "Plan" };

/**
 * Plan shows the month’s margin, grouped lines and thirteen-month outlook, or a line
 * editor in the detail pane (`?line=<id>` or `?line=new&group=<id>`).
 * `?month=YYYY-MM` picks the month, `?all=1` shows lines that start later,
 * `?archived=1` lists the archived lines, `?line=new&from=<id>` copies a line. `panel` selects groups, subscriptions,
 * split payments, a provision or a shortfall. Figures come from the local
 * store, in the browser (`PlanRoute`).
 */
export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <Suspense fallback={<PlanSkeleton />}>
      <PlanContent searchParams={searchParams} />
    </Suspense>
  );
}

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

async function PlanContent({
  searchParams,
}: {
  searchParams: PageProps<"/plan">["searchParams"];
}) {
  const params = await searchParams;
  if (one(params.panel) === "subscriptions") redirect("/subscriptions");
  return (
    <PlanRoute
      params={{
        month: one(params.month),
        all: one(params.all),
        archived: one(params.archived),
        line: one(params.line),
        group: one(params.group),
        kind: one(params.kind),
        pot: one(params.pot),
        from: one(params.from),
        panel: one(params.panel),
        source: one(params.source),
      }}
    />
  );
}
