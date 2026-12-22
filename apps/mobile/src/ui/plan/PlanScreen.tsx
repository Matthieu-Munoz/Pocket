// Plan uses Home's deployed month header. Native stack details leave the list mounted.
import {
  backToNowLabel,
  budgetMonthRange,
  type Group,
  type Line,
  type LineKind,
  type MonthKey,
  monthSwitcherText,
  planBoard,
  planPocket,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { router, useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, {
  type EntryAnimationsValues,
  type ExitAnimationsValues,
  ReduceMotion,
  type SharedValue,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { runOnUISync } from "react-native-worklets";
import { lateChangeOf } from "@/data/close";
import { deviceToday } from "@/data/today";
import { openAfterClose } from "../activity/routes";
import { takeViewSwitch, viewEntering } from "../ahead/view-switch";
import { useBackToNow } from "../bars/chrome";
import { HomeHeader } from "../bars/Headers";
import { MonthNote } from "../bars/MonthNote";
import { closedMonths } from "../bars/month-list";
import { COPY } from "../copy";
import { springFor } from "../motion";
import { resumeTarget, setupStateOf } from "../setup/route";
import { SETUP_PHASE_STEPS } from "../setup/steps";
import { sharedMonth, useSharedMonth } from "../shared-month";
import { Button } from "../system/Button";
import { ConfirmDialog } from "../system/ConfirmDialog";
import { IconButton } from "../system/IconButton";
import { BAR_MENU_ANCHOR, OverflowMenu } from "../system/OverflowMenu";
import { Refreshable } from "../system/Refreshable";
import { Screen, ScreenScrollView, useScreenScrollY } from "../system/Screen";
import { Delayed, StoreFailed } from "../system/StoreGate";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { planAddMenu } from "./add-menu";
import { takeSaved, usePlanInput } from "./board-data";
import { monthDirection } from "./choreography";
import { PLAN_COPY, PLAN_SCREENS_COPY as PS } from "./copy";
import { openGroup, useGroupActions } from "./GroupActions";
import { groupBands, movable } from "./group-order";
import { followMonthAxis, planMonth } from "./month-axis";
import { Board } from "./PlanBoard";
import { PlanSkeleton } from "./PlanSkeleton";
import {
  countLineOperations,
  lineMenu,
  recreateLineBody,
} from "./plan-actions";
import { deleteLineBody, deleteLineTitle } from "./plan-copy";
import {
  buildPlanContext,
  type MonthBounds,
  monthBounds,
  type PlanSource,
  rulesOrDefault,
} from "./plan-data";
import { type PlanPosition, usePlanScroll } from "./plan-scroll";
import { localApi as api, usePocketData } from "./pocket-store";
import { writeErrorMessage } from "./useOnline";
import { usePlan } from "./usePlan";

function newLine(group?: string, kind?: LineKind) {
  router.push({
    pathname: "/plan/line/[id]",
    params: { id: "new", group, kind },
  });
}
const openGroupOrder = () => router.push("/plan/groups");

export function PlanScreen({ position }: { position?: PlanPosition }) {
  const { state } = usePlan();
  // Match the native scroll view on its first frame, before onScroll.
  const [initialPosition] = useState(() => position?.current);
  const { top } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { data } = usePocketData(deviceToday());
  const [menuOpen, setMenuOpen] = useState(false);
  const ready = state.status === "ready" ? state : null;
  const rules = useMemo(
    () => (ready ? rulesOrDefault(ready.source.rules, ready.today) : null),
    [ready],
  );
  const bounds = useMemo(
    () => (ready ? monthBounds(ready.source.rules, ready.today) : null),
    [ready],
  );
  // Shared with Activity for the session (patterns § Month navigation).
  const [picked, setPicked] = useSharedMonth();
  const month = planMonth(bounds, picked);
  const closed = useMemo(
    () => closedMonths(data?.closes ?? []),
    [data?.closes],
  );
  useBackToNow(
    "plan",
    ready && rules && bounds && month !== bounds.current
      ? backToNowLabel(ready.today, rules)
      : null,
    () => setPicked(null),
  );
  const add = () => setMenuOpen(true);
  const label = PS.addLineToPlan;
  const actions =
    width / fontScale < 360 ? (
      <IconButton icon="add" label={label} onPress={add} />
    ) : (
      <Button
        bar
        variant="tonal"
        label={PS.line}
        accessibilityLabel={label}
        icon="add"
        onPress={add}
      />
    );
  return (
    <View style={{ flex: 1 }}>
      <Screen
        tab="plan"
        title={ready ? undefined : COPY.tabs.plan}
        header={
          ready && rules && bounds && month ? (
            <HomeHeader
              initiallyScrolled={
                initialPosition?.month === month && initialPosition.y > 0
              }
              actions={actions}
              model={{
                month,
                today: ready.today,
                rules,
                bounds,
                closed,
                marginFor: ready.source.lines.length
                  ? (key) =>
                      planPocket({
                        ...buildPlanContext(ready.source, ready.today),
                        month: key,
                        range: budgetMonthRange(key, rules),
                      }).margin
                  : undefined,
                onChange: setPicked,
                sync: data,
              }}
            />
          ) : undefined
        }
      >
        {state.status === "loading" ? (
          <Delayed>
            <PlanSkeleton />
          </Delayed>
        ) : state.status === "error" ? (
          <StoreFailed />
        ) : bounds && month ? (
          <PlanContent
            position={position}
            source={state.source}
            today={state.today}
            bounds={bounds}
            month={month}
          />
        ) : null}
      </Screen>
      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        anchor={[BAR_MENU_ANCHOR, { top: top + size.topAppBarCompact }]}
        groups={planAddMenu({
          newLine: (kind) => newLine(undefined, kind),
          instalment: () => router.push("/plan/instalment/new"),
          setAside: () => router.push("/plan/set-aside/new"),
          groups: openGroupOrder,
        })}
      />
    </View>
  );
}
const SPATIAL = springFor(motion.expressive.spatialDefault);
const EFFECTS = springFor(motion.expressive.effectsDefault);
/** Reduced forms are fades, which run whatever the system setting. */
const REDUCED_EFFECTS = { ...EFFECTS, reduceMotion: ReduceMotion.Never };
/**
 * Shared axis X (06 § Transitions, Month switching): the new month's content
 * comes in from `offset-shared-axis` on the side time moves to, the old one
 * leaves the other way, both fading. `axis` is +1 / −1 for the change being
 * made, 0 before any (the first content doesn't slide in). Reduced motion:
 * the fade alone.
 */
function sharedAxis(
  axis: SharedValue<number>,
  direction: number,
  reduced: boolean,
) {
  const distance = motion.offset.sharedAxis;
  const entering = (_values: EntryAnimationsValues) => {
    "worklet";
    if (direction === 0) return { initialValues: {}, animations: {} };
    if (reduced)
      return {
        initialValues: { opacity: 0 },
        animations: { opacity: withSpring(1, REDUCED_EFFECTS) },
      };
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: direction * distance }],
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

/**
 * Sets the slide's direction on the UI runtime now, not at the next flush of
 * the JS queue: React renders the pick in the same task, and the removed
 * content's exit runs on its commit, ahead of a queued write.
 */
function writeAxis(axis: SharedValue<number>, step: number) {
  "worklet";
  axis.value = step;
}

function PlanContent({
  position,
  source: ctx,
  today,
  bounds,
  month,
}: {
  position?: PlanPosition;
  source: PlanSource;
  today: import("@pocket/shared").IsoDate;
  bounds: MonthBounds;
  month: MonthKey;
}) {
  const reduced = useReducedMotion();
  const [switched] = useState(takeViewSwitch);
  const [viewEnter] = useState(() => viewEntering(switched, reduced));
  const { data } = usePocketData(today);
  const input = usePlanInput(ctx.rules, today, month);
  const focused = useIsFocused();
  const board = useMemo(
    () => (input ? planBoard(input, today) : null),
    [input, today],
  );
  // A return commits the fresh board and the local save cue together.
  const [{ shownBoard, saved, shownMonth }, setDisplay] = useState<{
    shownBoard: typeof board;
    shownMonth: MonthKey;
    saved: { id: string } | null;
  }>({ shownBoard: board, shownMonth: month, saved: null });
  useEffect(() => {
    if (!focused) return;
    const id = takeSaved();
    setDisplay({
      shownBoard: board,
      shownMonth: month,
      saved: id ? { id } : null,
    });
  }, [board, focused, month]);
  const display = shownMonth === month ? shownBoard : board;
  const snackbar = useSnackbar();
  const scroll = usePlanScroll(month, position, useScreenScrollY());
  const [, setMonth] = useSharedMonth();
  const resume = useMemo(() => {
    if (!data) return null;
    const state = setupStateOf(data.settings);
    return resumeTarget(state, SETUP_PHASE_STEPS);
  }, [data]);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);
  const axis = useSharedValue(0);
  // The first content mounts with no entering animation at all: an empty
  // custom one left Plan's first content laid out but invisible on Android.
  // A month change while Plan shows (the header, the accessory) slides.
  const shown = useRef(month);
  const slides = useRef(false);
  const direction = useRef(0);
  if (shown.current !== month) {
    direction.current = monthDirection(shown.current, month);
    slides.current = true;
    shown.current = month;
  }
  // The new content's entrance takes the direction with it; the leaving
  // content's exit reads it from the shared value. That value is written at
  // the pick, in the shared month's listener, synchronously on the UI
  // runtime, before React renders the change: the exit runs when Fabric
  // commits the removal, ahead of any effect or queued `set` (never during
  // the render either: Reanimated's warning, AS-16). Checked on the
  // emulator: the exit read 0, then the previous side, with a queued write.
  const slide = sharedAxis(axis, direction.current, reduced);
  const where = useRef(bounds);
  where.current = bounds;
  useEffect(
    () =>
      followMonthAxis(
        sharedMonth,
        () => shown.current,
        (picked) => planMonth(where.current, picked),
        (step) => runOnUISync(writeAxis, axis, step),
      ),
    [axis],
  );
  // A one-line group's long-press: the editor's menu, run from the list.
  const archiveLine = async (line: Line) => {
    try {
      await api.linesArchive({ params: { id: line.id } });
      snackbar.show({
        message: PLAN_COPY.lineArchived,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => {
            api
              .linesUnarchive({ params: { id: line.id } })
              .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  /** Without history: deleted with undo. With: only after the dialog, no undo. */
  const deleteLine = async (line: Line, withUndo: boolean) => {
    const saved = ctx.overrides.filter((o) => o.lineId === line.id);
    try {
      await api.linesDelete({ params: { id: line.id } });
      if (!withUndo) return;
      snackbar.show({
        message: PLAN_COPY.lineDeleted,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => {
            api
              .linesCreate({ body: recreateLineBody(line) })
              .then(() =>
                Promise.all(
                  saved.map((o) =>
                    api.lineOverridesPut({
                      params: { id: line.id, month: o.month },
                      body: { amount: o.amount },
                    }),
                  ),
                ),
              )
              .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  const askDelete = async (line: Line) => {
    try {
      const count = countLineOperations(data?.transactions ?? [], line.id);
      if (count === 0) await deleteLine(line, true);
      else setDeleteAsk({ line, count });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  const orderable = groupBands(ctx);
  const canMove = (group: Group) => movable(orderable, group.id);
  const { dialog, groupMenu, archiveGroupAsking } = useGroupActions(
    ctx.lines,
    (g) =>
      canMove(g) ? [{ label: PLAN_COPY.move, onPress: openGroupOrder }] : [],
  );
  const rowMenuOf = (group: Group, line: Line) =>
    lineMenu({
      archiveLine: () => void archiveLine(line),
      deleteLine: () => void askDelete(line),
      group: {
        edit: () => openGroup(group.id),
        move: canMove(group) ? openGroupOrder : null,
        archive: () => archiveGroupAsking(group),
      },
    });

  const note = monthSwitcherText(
    month,
    today,
    rulesOrDefault(ctx.rules, today),
    {
      menu: false,
      closed: display?.closed,
      lateChange: display?.closed && input ? lateChangeOf(input, month) : null,
    },
  ).note;
  return (
    <Refreshable>
      <ScreenScrollView
        ref={scroll.ref}
        contentOffset={scroll.initial}
        onContentSizeChange={scroll.restore}
        nestedScrollEnabled
        contentContainerStyle={{ paddingHorizontal: space[4] }}
      >
        {dialog}
        {deleteAsk ? (
          <ConfirmDialog
            title={deleteLineTitle(deleteAsk.line.name)}
            body={deleteLineBody(deleteAsk.count)}
            alternative={{
              label: PLAN_COPY.archive,
              onPress: () => {
                const { line } = deleteAsk;
                setDeleteAsk(null);
                void archiveLine(line);
              },
            }}
            confirm={PLAN_COPY.remove}
            destructive
            cancel={PLAN_COPY.cancel}
            onClose={() => setDeleteAsk(null)}
            onConfirm={() => {
              const { line } = deleteAsk;
              setDeleteAsk(null);
              void deleteLine(line, false);
            }}
          />
        ) : null}
        <Animated.View entering={viewEnter}>
          <Animated.View
            key={month}
            entering={!reduced && slides.current ? slide.entering : undefined}
            exiting={reduced ? undefined : slide.exiting}
          >
            {display ? (
              <Board
                board={display}
                month={month}
                current={bounds.current}
                saved={focused && shownMonth === month ? saved : null}
                groups={ctx.groups}
                pots={input?.pots}
                scroll={scroll.ref}
                choose={setMonth}
                add={(kind) => newLine(undefined, kind)}
                menu={(g, line) => (line ? rowMenuOf(g, line) : groupMenu(g))}
              >
                {note && display.closed ? (
                  <Button
                    variant="text"
                    flush="start"
                    icon="edit_calendar"
                    label={note}
                    onPress={() => openAfterClose({ month })}
                  />
                ) : note ? (
                  // The scroll content already pads 16: the title's edge.
                  <MonthNote note={note} inset={false} />
                ) : null}
                {resume ? (
                  <Button
                    variant="text"
                    flush="start"
                    icon="arrow_forward"
                    label={PLAN_COPY.resumeSetup}
                    onPress={() => router.push(resume as `/setup/${string}`)}
                  />
                ) : null}
              </Board>
            ) : null}
          </Animated.View>
        </Animated.View>
      </ScreenScrollView>
    </Refreshable>
  );
}
