import {
  type Id,
  idSchema,
  type MonthKey,
  monthKeySchema,
} from "@pocket/shared";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/server/db";
import { countLineTransactions } from "@/server/services/lines";
import { PageMonthHeader } from "@/ui/bars/month-header";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";
import { loadPlanClose, loadPlanData } from "./load-plan";
import { PlanScreen, type PlanSelection } from "./plan-screen";

export const metadata: Metadata = { title: "Plan" };

/**
 * Plan (plan.md): the month's summary figures, groups and lines, and the line
 * editor in the detail pane (`?line=<id>` or `?line=new&group=<id>`).
 * `?month=YYYY-MM` picks the month, `?all=1` shows lines that start later,
 * `?archived=1` lists the archived lines.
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
  const data = await loadPlanData();
  const parsedMonth = monthKeySchema.safeParse(one(params.month));
  const month: MonthKey = parsedMonth.success ? parsedMonth.data : data.current;
  const showNotStarted = one(params.all) === "1";
  const archivedView = one(params.archived) === "1";

  const closed = await loadPlanClose(data, month);
  const ctx = {
    ...planContext({
      rules: data.rules,
      groups: [...data.groups, ...data.archivedGroups],
      lines: [...data.lines, ...data.archivedLines],
      overrides: data.overrides,
    }),
    // A closed month's rollover rows say what they carried in.
    carried: closed?.carried ?? [],
  };
  const view = buildPlanView({
    month,
    current: data.current,
    ctx,
    showNotStarted,
    close: closed?.close ?? null,
  });

  let selection: PlanSelection = null;
  const lineParam = one(params.line);
  if (lineParam === "new") {
    const groupParam = idSchema.safeParse(one(params.group));
    const group =
      data.groups.find((g) => groupParam.success && g.id === groupParam.data) ??
      data.groups[0];
    if (group) selection = { kind: "new", groupId: group.id };
  } else if (lineParam) {
    const id = idSchema.safeParse(lineParam);
    const line = id.success
      ? [...data.lines, ...data.archivedLines].find((l) => l.id === id.data)
      : undefined;
    if (line) {
      selection = {
        kind: "line",
        line,
        transactionCount: await countLineTransactions(getDb(), line.id as Id),
      };
    }
  }

  return (
    <PlanScreen
      month={month}
      current={data.current}
      today={data.today}
      min={data.min}
      max={data.max}
      rules={data.rules}
      closedMonths={data.closedMonths}
      lateChange={data.lateChanges[month] ?? null}
      view={view}
      showNotStarted={showNotStarted}
      archivedView={archivedView}
      groups={data.groups}
      archivedGroups={data.archivedGroups}
      lines={data.lines}
      archivedLines={data.archivedLines}
      overrides={data.overrides}
      accounts={data.accounts}
      pots={data.pots}
      instalmentTransactions={data.instalmentTransactions}
      defaultAccountId={data.settings.defaultAccountId}
      setupStep={
        data.settings.setupDoneAt
          ? null
          : (data.settings.setupStep ?? "start-day")
      }
      selection={selection}
    />
  );
}

/** Loading (plan.md § States): the figures as blocks, two skeleton groups. */
function PlanSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8">
      <PageMonthHeader title="Plan" />
      <div aria-hidden data-skeleton="" className="flex flex-col gap-6">
        <div className="flex gap-6">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 w-32 rounded-small bg-surface-container-high"
            />
          ))}
        </div>
        {[0, 1].map((g) => (
          <div key={g} className="flex flex-col gap-3">
            <div className="h-6 w-40 rounded-small bg-surface-container-high" />
            {[0, 1].map((l) => (
              <div key={l} className="flex items-center gap-3">
                <div className="size-avatar-dense rounded-full bg-surface-container-high" />
                <div className="h-4 flex-1 rounded-small bg-surface-container-high" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
