// The Plan tab, read-only (plan.md § Android layout: lines). The month
// switcher, the month's summary figures, then the groups with their totals
// and their lines. Editing, the _À venir_ segment and the app bar's actions
// (Abonnements, overflow) arrive with later phases.
//
// Motion (06-motion-haptics): nothing for the first 300 ms of a load, then
// the skeleton; the content arrives (`Arrival`); a month change slides the
// content under the switcher along the shared axis in the direction of time
// (reduced: a cross-fade); a group's rows fade in and out while the groups
// below move (reduced: rows fade only).
import {
  type IsoDate,
  type MonthKey,
  monthSwitcherText,
  monthWords,
} from "@pocket/shared";
import { motion, space } from "@pocket/tokens";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  type EntryAnimationsValues,
  type ExitAnimationsValues,
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { COPY } from "../copy";
import { springFor } from "../motion";
import { EmptyState } from "../pocket/EmptyState";
import { useSharedMonth } from "../shared-month";
import { Button } from "../system/Button";
import { Screen } from "../system/Screen";
import { ArrivalScope, Arrive } from "./Arrival";
import { monthDirection, SKELETON_AFTER_MS } from "./choreography";
import { notStartedYet, PLAN_COPY } from "./copy";
import { EmptyGroup, GroupHeader } from "./GroupHeader";
import { MonthNote, MonthSwitcher } from "./MonthSwitcher";
import { PlanLineRow } from "./PlanLineRow";
import { PlanSkeleton } from "./PlanSkeleton";
import { PlanSummaryFigures } from "./PlanSummaryFigures";
import {
  buildPlanContext,
  monthBounds,
  type PlanSource,
  planNeedsOnline,
  planView,
} from "./plan-data";
import { type PlanState, usePlan } from "./usePlan";

export function PlanScreen() {
  const { state, retry } = usePlan();
  return (
    <Screen title={COPY.tabs.plan} topLevel>
      {state.status === "loading" ? (
        <Loading />
      ) : state.status === "error" ? (
        <ErrorState state={state} retry={retry} />
      ) : (
        <PlanContent source={state.source} today={state.today} />
      )}
    </Screen>
  );
}

/** Blank under 300 ms, then the skeleton (patterns § Loading). */
function Loading() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), SKELETON_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return late ? <PlanSkeleton /> : null;
}

function ErrorState({
  state,
  retry,
}: {
  state: Extract<PlanState, { status: "error" }>;
  retry: () => void;
}) {
  return (
    <EmptyState
      icon="cloud_off"
      title={state.message}
      action={
        <Button
          variant="text"
          label={PLAN_COPY.retry}
          loading={state.retrying}
          onPress={retry}
        />
      }
    />
  );
}

/** Groups collapsed on this device, kept while the app runs (all expanded at first). */
const collapsedGroups = new Set<string>();

const SPATIAL = springFor(motion.expressive.spatialDefault);
const EFFECTS = springFor(motion.expressive.effectsDefault);
/** Reduced forms are fades, which run whatever the system setting. */
const REDUCED_EFFECTS = { ...EFFECTS, reduceMotion: ReduceMotion.Never };
const HEIGHT = motion.standard.spatialDefault;

const ROWS_IN = FadeIn.springify()
  .dampingRatio(motion.expressive.effectsDefault.dampingRatio)
  .stiffness(motion.expressive.effectsDefault.stiffness)
  .reduceMotion(ReduceMotion.Never);
const ROWS_OUT = FadeOut.springify()
  .dampingRatio(motion.expressive.effectsDefault.dampingRatio)
  .stiffness(motion.expressive.effectsDefault.stiffness)
  .reduceMotion(ReduceMotion.Never);
const GROUPS_MOVE = LinearTransition.springify()
  .dampingRatio(HEIGHT.dampingRatio)
  .stiffness(HEIGHT.stiffness);

/**
 * Shared axis X (06 § Transitions, Month switching): the new month's content
 * comes in from `offset-shared-axis` on the side time moves to, the old one
 * leaves the other way, both fading. `axis` is +1 / −1 for the change being
 * made, 0 before any (the first content doesn't slide in). Reduced motion:
 * the fade alone.
 */
function sharedAxis(axis: SharedValue<number>, reduced: boolean) {
  const distance = motion.offset.sharedAxis;
  const entering = (_values: EntryAnimationsValues) => {
    "worklet";
    if (axis.value === 0) return { initialValues: {}, animations: {} };
    if (reduced)
      return {
        initialValues: { opacity: 0 },
        animations: { opacity: withSpring(1, REDUCED_EFFECTS) },
      };
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: axis.value * distance }],
      },
      animations: {
        opacity: withSpring(1, EFFECTS),
        transform: [{ translateX: withSpring(0, SPATIAL) }],
      },
    };
  };
  const exiting = (_values: ExitAnimationsValues) => {
    "worklet";
    if (axis.value === 0) return { initialValues: {}, animations: {} };
    if (reduced)
      return {
        initialValues: { opacity: 1 },
        animations: { opacity: withSpring(0, REDUCED_EFFECTS) },
      };
    return {
      initialValues: { opacity: 1, transform: [{ translateX: 0 }] },
      animations: {
        opacity: withSpring(0, EFFECTS),
        transform: [
          { translateX: withSpring(-axis.value * distance, SPATIAL) },
        ],
      },
    };
  };
  return { entering, exiting };
}

function PlanContent({
  source,
  today,
}: {
  source: PlanSource;
  today: IsoDate;
}) {
  const reduced = useReducedMotion();
  const bounds = useMemo(
    () => monthBounds(source.rules, today),
    [source, today],
  );
  const ctx = useMemo(() => buildPlanContext(source, today), [source, today]);
  // Shared with Activity for the session (patterns § Month navigation).
  const [picked, setPicked] = useSharedMonth();
  const month =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current;
  const [revealed, setRevealed] = useState<MonthKey | null>(null);
  const view = useMemo(
    () => planView(month, ctx, { reveal: revealed === month }),
    [month, ctx, revealed],
  );
  const [collapsed, setCollapsed] = useState(() => new Set(collapsedGroups));
  /** The group just opened: only its rows fade in (not every group on arrival). */
  const [opened, setOpened] = useState<string | null>(null);
  const axis = useSharedValue(0);
  const slide = sharedAxis(axis, reduced);

  if (view.empty) {
    // Read-only until Phase 3 (R7): the sentence, no button.
    return <EmptyState icon="edit_note" title={PLAN_COPY.empty} />;
  }

  const changeMonth = (next: MonthKey) => {
    axis.value = monthDirection(month, next);
    setOpened(null);
    setPicked(next);
  };
  const toggle = (groupId: string) => {
    if (collapsedGroups.has(groupId)) {
      collapsedGroups.delete(groupId);
      setOpened(groupId);
    } else collapsedGroups.add(groupId);
    setCollapsed(new Set(collapsedGroups));
  };
  const options = { month, current: bounds.current };
  // Older than the cache: its carry isn't on the phone (`planNeedsOnline`).
  const online = planNeedsOnline(month, source, today);
  const text = monthSwitcherText(month, today, ctx.rules, { menu: false });
  const footer =
    text.isFuture && view.notStarted && revealed !== month
      ? notStartedYet(
          view.notStarted.count,
          monthWords(view.notStarted.from, bounds.current),
        )
      : null;

  // Arrival order, top to bottom: switcher (0), figures (1), then the
  // headers and rows as they show.
  const order = new Map<string, number>();
  for (const section of view.sections) {
    order.set(section.group.id, order.size + 2);
    if (collapsed.has(section.group.id)) continue;
    for (const p of section.lines) order.set(p.line.id, order.size + 2);
  }
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ArrivalScope>
        <Arrive index={0}>
          <MonthSwitcher
            month={month}
            today={today}
            bounds={bounds}
            rules={ctx.rules}
            onChange={changeMonth}
          />
        </Arrive>
        <Animated.View
          key={month}
          entering={slide.entering}
          exiting={slide.exiting}
        >
          {online ? (
            <Arrive index={1}>
              <EmptyState variant="section" title={PLAN_COPY.onlineOnly} />
            </Arrive>
          ) : (
            <Arrive index={1}>
              {text.note ? <MonthNote note={text.note} /> : null}
              <PlanSummaryFigures
                summary={view.summary}
                month={month}
                currentMonth={bounds.current}
              />
            </Arrive>
          )}
          {(online ? [] : view.sections).map((section) => {
            const expanded = !collapsed.has(section.group.id);
            return (
              <Animated.View
                key={section.group.id}
                layout={reduced ? undefined : GROUPS_MOVE}
              >
                <Arrive index={order.get(section.group.id) ?? 0}>
                  <GroupHeader
                    section={section}
                    expanded={expanded}
                    onToggle={() => toggle(section.group.id)}
                  />
                </Arrive>
                {expanded ? (
                  <Animated.View
                    entering={opened === section.group.id ? ROWS_IN : undefined}
                    exiting={ROWS_OUT}
                  >
                    {section.lines.length === 0 ? (
                      <EmptyGroup text={PLAN_COPY.emptyGroup} />
                    ) : null}
                    {section.lines.map((p, j) => (
                      <Arrive key={p.line.id} index={order.get(p.line.id) ?? 0}>
                        <PlanLineRow
                          planned={p}
                          group={section.group}
                          options={options}
                          divider={j < section.lines.length - 1}
                        />
                      </Arrive>
                    ))}
                  </Animated.View>
                ) : null}
              </Animated.View>
            );
          })}
          {footer ? (
            <View style={styles.footer}>
              <Button
                variant="text"
                label={footer}
                onPress={() => setRevealed(month)}
              />
            </View>
          ) : null}
        </Animated.View>
      </ArrivalScope>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Lists end with `space.20` (04-layout § Android compact window).
  content: { paddingBottom: space[20] },
  footer: {
    alignItems: "flex-start",
    paddingHorizontal: space[1],
    marginTop: space[4],
  },
});
