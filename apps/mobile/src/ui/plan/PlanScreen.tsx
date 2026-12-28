// Plan uses Home's deployed month header. Native stack details leave the list mounted.
import {
  backToNowLabel,
  budgetMonthRange,
  type Group,
  type LineType,
  type MonthKey,
  monthSwitcherText,
  type PlanBoard,
  planBoard,
  planPocket,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { lateChangeOf } from "@/data/close";
import { deviceToday } from "@/data/today";
import { openAfterClose } from "../activity/routes";
import { takeViewSwitch } from "../ahead/view-switch";
import { useBackToNow } from "../bars/chrome";
import { HomeHeader } from "../bars/Headers";
import { MonthNote } from "../bars/MonthNote";
import { closedMonths } from "../bars/month-list";
import { COPY } from "../copy";
import { DiscoveryMouth } from "../discover/DiscoveryMouth";
import { resumeTarget, setupStateOf } from "../setup/route";
import { SETUP_PHASE_STEPS } from "../setup/steps";
import { useSharedMonth } from "../shared-month";
import { Arrival } from "../system/Arrive";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { BAR_MENU_ANCHOR, OverflowMenu } from "../system/OverflowMenu";
import { Refreshable } from "../system/Refreshable";
import { Screen, ScreenScrollView, useScreenScrollY } from "../system/Screen";
import { SharedAxis } from "../system/SharedAxis";
import { StoreGate } from "../system/StoreGate";
import { useScreenShown } from "../system/screen-shown";
import { planAddMenu } from "./add-menu";
import { usePlanInput } from "./board-data";
import { firstArrival, monthDirection } from "./choreography";
import { PLAN_COPY, PLAN_SCREENS_COPY as PS } from "./copy";
import { useGroupActions } from "./GroupActions";
import { groupBands, movable } from "./group-order";
import { planMonth } from "./month-axis";
import { Board, openLine } from "./PlanBoard";
import { PlanSkeleton } from "./PlanSkeleton";
import {
  buildPlanContext,
  type MonthBounds,
  monthBounds,
  type PlanSource,
  rulesOrDefault,
} from "./plan-data";
import { type PlanPosition, usePlanScroll } from "./plan-scroll";
import { usePocketData } from "./pocket-store";
import { useShownBoard } from "./shown-board";
import { useLineActions } from "./use-line-actions";
import { usePlan } from "./usePlan";

function newLine(group?: string, kind?: LineType) {
  router.push({
    pathname: "/plan/line/[id]",
    params: { id: "new", group, kind },
  });
}
const openGroupOrder = () => router.push("/plan/groups");

/**
 * What the discovery slip's _Voir_ opens: the first spending line whose amount
 * can differ for one month, where its editor asks (_[Mois] seulement_).
 */
const changeable = (board: PlanBoard) =>
  board.sections
    .filter((section) => section.kind === "spending")
    .flatMap((section) => section.clusters.flatMap((c) => c.rows))
    .find(
      ({ line }) => line.frequency === "monthly" || line.frequency === "weekly",
    )?.line;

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
        <StoreGate
          data={ready && bounds && month ? { ...ready, bounds, month } : null}
          failed={state.status === "error"}
          skeleton={<PlanSkeleton />}
        >
          {(shown) => (
            <PlanContent
              position={position}
              source={shown.source}
              today={shown.today}
              bounds={shown.bounds}
              month={shown.month}
            />
          )}
        </StoreGate>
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
  const [switched] = useState(takeViewSwitch);
  const shown = useScreenShown();
  const { focused } = shown;
  // Come back from another view of the tab, or slid in by its switch, the
  // lines don't arrive too; they do once another tab was chosen meanwhile.
  const [still, setStill] = useState(
    () => !firstArrival(switched) || !!position?.current,
  );
  if (still && !shown.chosen) setStill(false);
  const { data } = usePocketData(today);
  const input = usePlanInput(ctx.rules, today, month);
  const board = useMemo(
    () => (input ? planBoard(input, today) : null),
    [input, today],
  );
  // A return shows the fresh board and the local save's cue together.
  const {
    board: display,
    saved,
    saves,
    own,
  } = useShownBoard(board, month, shown);
  const scroll = usePlanScroll(month, position, useScreenScrollY());
  const [, setMonth] = useSharedMonth();
  const resume = useMemo(() => {
    if (!data) return null;
    const state = setupStateOf(data.settings);
    return resumeTarget(state, SETUP_PHASE_STEPS);
  }, [data]);
  const orderable = groupBands(ctx);
  const canMove = (group: Group) => movable(orderable, group.id);
  const { dialog, groupMenu } = useGroupActions(ctx.lines, (g) =>
    canMove(g) ? [{ label: PLAN_COPY.move, onPress: openGroupOrder }] : [],
  );
  // A row's hold: the editor's menu, run from the list.
  const lineActions = useLineActions({
    data,
    today,
    month,
    input,
    board: display,
  });

  const example = display ? changeable(display) : undefined;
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
        {lineActions.dialogs}
        <Arrival ready={!!display && !still}>
          <SharedAxis at={month} direction={monthDirection} enters={switched}>
            {display ? (
              <Board
                board={display}
                month={month}
                current={bounds.current}
                saved={focused ? saved : null}
                saves={saves}
                own={own}
                groups={ctx.groups}
                lines={ctx.lines}
                pots={input?.pots}
                scroll={scroll.ref}
                choose={setMonth}
                discovery={(figure) => (
                  <DiscoveryMouth
                    screen="plan"
                    // A month that is over keeps its amounts.
                    off={!example || month < bounds.current}
                    onOpen={() => example && openLine(example.id)}
                    figure={figure}
                  />
                )}
                add={(kind) => newLine(undefined, kind)}
                menu={(g, line) =>
                  line ? lineActions.menu(line) : groupMenu(g)
                }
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
          </SharedAxis>
        </Arrival>
      </ScreenScrollView>
    </Refreshable>
  );
}
