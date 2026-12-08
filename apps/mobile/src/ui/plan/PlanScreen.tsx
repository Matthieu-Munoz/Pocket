// The Plan tab, read-only (plan.md § Android layout: lines). The month
// switcher, the month's summary figures, then the groups with their totals
// and their lines. Editing, the _À venir_ segment and the app bar's actions
// (Abonnements, overflow) arrive with later phases.
import type { IsoDate, MonthKey } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { COPY } from "../copy";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { Screen } from "../system/Screen";
import { PLAN_COPY } from "./copy";
import { EmptyGroup, GroupHeader } from "./GroupHeader";
import { MonthSwitcher } from "./MonthSwitcher";
import { PlanLineRow } from "./PlanLineRow";
import { PlanSkeleton } from "./PlanSkeleton";
import { PlanSummaryFigures } from "./PlanSummaryFigures";
import {
  buildPlanContext,
  monthBounds,
  type PlanSource,
  planView,
} from "./plan-data";
import { usePlan } from "./usePlan";

export function PlanScreen() {
  const { state, retry } = usePlan();
  return (
    <Screen title={COPY.tabs.plan} topLevel>
      {state.status === "loading" ? (
        <PlanSkeleton />
      ) : state.status === "error" ? (
        <EmptyState
          icon="cloud_off"
          title={state.message}
          action={
            <Button variant="text" label={PLAN_COPY.retry} onPress={retry} />
          }
        />
      ) : (
        <PlanContent source={state.source} today={state.today} />
      )}
    </Screen>
  );
}

/** Groups collapsed on this device, kept while the app runs (all expanded at first). */
const collapsedGroups = new Set<string>();

function PlanContent({
  source,
  today,
}: {
  source: PlanSource;
  today: IsoDate;
}) {
  const bounds = useMemo(
    () => monthBounds(source.rules, today),
    [source, today],
  );
  const ctx = useMemo(() => buildPlanContext(source, today), [source, today]);
  const [picked, setPicked] = useState<MonthKey | null>(null);
  const month =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current;
  const view = useMemo(() => planView(month, ctx), [month, ctx]);
  const [collapsed, setCollapsed] = useState(() => new Set(collapsedGroups));

  if (view.empty) {
    return <EmptyState icon="edit_note" title={PLAN_COPY.empty} />;
  }

  const toggle = (groupId: string) => {
    if (collapsedGroups.has(groupId)) collapsedGroups.delete(groupId);
    else collapsedGroups.add(groupId);
    setCollapsed(new Set(collapsedGroups));
  };
  const options = { month, currentMonth: bounds.current };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <MonthSwitcher
        month={month}
        bounds={bounds}
        rules={ctx.rules}
        onChange={setPicked}
      />
      <PlanSummaryFigures
        summary={view.summary}
        month={month}
        currentMonth={bounds.current}
      />
      {view.sections.map((section, i) => {
        const expanded = !collapsed.has(section.group.id);
        return (
          <View key={section.group.id}>
            <GroupHeader
              section={section}
              expanded={expanded}
              onToggle={() => toggle(section.group.id)}
              first={i === 0}
            />
            {expanded && section.lines.length === 0 ? (
              <EmptyGroup text={PLAN_COPY.emptyGroup} />
            ) : null}
            {expanded
              ? section.lines.map((p, j) => (
                  <PlanLineRow
                    key={p.line.id}
                    planned={p}
                    group={section.group}
                    options={options}
                    divider={j < section.lines.length - 1}
                  />
                ))
              : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space[8] },
});
