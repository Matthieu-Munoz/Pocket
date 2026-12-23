import { createContext, useContext } from "react";
import { Button } from "../system/Button";
import { openGroup, useGroupActions } from "./GroupActions";

const Actions = createContext<((group: Group) => MenuItem[][]) | null>(null);

// `/plan/groups`, _Réorganiser les groupes_ (plan.md § Groups): from Plan's
// `more_vert`, and from a group's menu (_Déplacer_). The groups under their
// band, which they don't leave. A row's handle lifts it (elevation 2) and it
// follows the finger; the others make room on `spatial.default`, each new
// place ticks (06-motion-haptics § Other changes, § Haptics). A drag is
// never the only way (10-accessibility § Touch and pointer): a tap on the
// row opens _Monter_ / _Descendre_, which TalkBack has as actions too: the
// order is written at once, and the rows go from where they were to their
// new places on the same spring. An order a sync brings is just there. The
// order is the web's `group.patch` command, saved at once, offline too.
import {
  type Group,
  type Id,
  type LineKind,
  PLAN_BAND_TITLES,
} from "@pocket/shared";
import { corner, elevation, motion, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { settle } from "../settle";
import { Arrival, Arrive } from "../system/Arrive";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { type MenuItem, OverflowMenu } from "../system/OverflowMenu";
import { Pressable } from "../system/Pressable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { CONTAINER_MARGIN } from "./amount-column";
import { PLAN_COPY as C, PLAN_SCREENS_COPY as PS } from "./copy";
import {
  dropIndex,
  type GroupBand,
  groupBands,
  groupOrderWrites,
  moved,
  rowShift,
} from "./group-order";
import { localApi as api } from "./pocket-store";
import { writeErrorMessage } from "./useOnline";
import { usePlan } from "./usePlan";

const ROOM = springFor(motion.expressive.spatialDefault);
/** A dropped row reaches its place soon: the order is saved once it has. */
const LAND = springFor(motion.standard.spatialFast);
const tick = () => haptic("segmentTick");

type OnOrder = (ids: Id[], back: () => void) => void;

/** Every band, from its groups (tests render it without data). */
export function GroupOrderList({
  bands,
  onOrder,
}: {
  bands: readonly GroupBand[];
  /** A band's groups in their new order; `back` when it couldn't be saved. */
  onOrder: OnOrder;
}) {
  return (
    <View>
      {bands.map((band, i) => (
        // After _Nouveau groupe_.
        <Arrive key={band.kind} index={i + 1}>
          <BandGroups kind={band.kind} groups={band.groups} onOrder={onOrder} />
        </Arrive>
      ))}
    </View>
  );
}

/** What a band's drag moves, on the UI thread: the lifted row and its place. */
type Drag = {
  /** The lifted row, -1 with none. */
  from: SharedValue<number>;
  to: SharedValue<number>;
  dy: SharedValue<number>;
  heights: SharedValue<number[]>;
};

/** _Monter_ or _Descendre_, until the rows are drawn in the order it asked. */
type Step = { from: number; to: number; heights: number[]; order: string };

function BandGroups({
  kind,
  groups,
  onOrder,
}: {
  kind: LineKind;
  groups: readonly Group[];
  onOrder: OnOrder;
}) {
  const { colors } = useTheme();
  const from = useSharedValue(-1);
  const to = useSharedValue(-1);
  const dy = useSharedValue(0);
  const heights = useSharedValue<number[]>(groups.map(() => size.listOneLine));
  const drag: Drag = { from, to, dy, heights };
  const order = groups.map((g) => g.id).join();
  const rest = useCallback(() => {
    from.value = -1;
    to.value = -1;
    dy.value = 0;
  }, [from, to, dy]);
  const step = useRef<Step | null>(null);
  // Dropped: the rows are drawn in their new order, no shift left. The rows
  // have read the step by then: a child's effects come first.
  useLayoutEffect(() => {
    if (step.current?.order === order) step.current = null;
    rest();
  }, [order, rest]);
  const move = (a: number, b: number) => {
    if (a !== b)
      onOrder(
        moved(
          groups.map((g) => g.id),
          a,
          b,
        ),
        // Not saved: the order stays, so the row goes back and drags again.
        () => {
          step.current = null;
          rest();
        },
      );
  };
  const stepTo = (a: number, b: number) => {
    tick();
    const next = moved(
      groups.map((g) => g.id),
      a,
      b,
    );
    step.current = {
      from: a,
      to: b,
      heights: [...heights.get()],
      order: next.join(),
    };
    move(a, b);
  };
  return (
    <View>
      <Text
        accessibilityRole="header"
        style={[
          textStyle("titleMedium"),
          styles.band,
          { color: colors.onSurface },
        ]}
      >
        {PLAN_BAND_TITLES[kind]}
      </Text>
      <View
        style={[
          styles.container,
          { backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        {groups.map((group, i) => (
          <GroupRow
            key={group.id}
            group={group}
            index={i}
            count={groups.length}
            drag={drag}
            order={order}
            step={step}
            onMove={move}
            onStep={stepTo}
          />
        ))}
      </View>
    </View>
  );
}

function GroupRow({
  group,
  index,
  count,
  drag,
  order,
  step,
  onMove,
  onStep,
}: {
  group: Group;
  index: number;
  count: number;
  drag: Drag;
  /** The band's groups as drawn now. */
  order: string;
  step: RefObject<Step | null>;
  onMove: (from: number, to: number) => void;
  /** _Monter_, _Descendre_: a place up or down. */
  onStep: (from: number, to: number) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const { from, to, dy, heights } = drag;
  /** This touch lifted the row: `from` stays set while a drop is saved. */
  const lifted = useSharedValue(false);
  const alone = count < 2;
  const menu = useContext(Actions);
  const up: MenuItem[] =
    index > 0
      ? [{ label: C.moveUp, onPress: () => onStep(index, index - 1) }]
      : [];
  const down: MenuItem[] =
    index < count - 1
      ? [{ label: C.moveDown, onPress: () => onStep(index, index + 1) }]
      : [];

  // Drawn at its new place, it starts from the one it had. Two writes can
  // bring one step, so an order in between is only passed through.
  const reduced = useReducedMotion();
  const away = useSharedValue(0);
  const drawnAt = useRef(index);
  useLayoutEffect(() => {
    const was = drawnAt.current;
    const asked = step.current;
    if (asked && asked.order !== order) return;
    drawnAt.current = index;
    if (!asked || reduced) return;
    const shift = rowShift(asked.heights, was, asked.from, asked.to);
    if (shift === 0) return;
    away.value = away.get() - shift;
    away.value = withSpring(0, ROOM);
  }, [order, index, step, reduced, away]);

  const pan = usePanGesture({
    minDistance: 1,
    onActivate: () => {
      "worklet";
      // One row at a time, and none while the last one lands.
      if (from.value !== -1) return;
      lifted.value = true;
      from.value = index;
      to.value = index;
    },
    onUpdate: (e) => {
      "worklet";
      if (!lifted.value) return;
      dy.value = e.translationY;
      const at = dropIndex(heights.value, index, e.translationY);
      if (at === to.value) return;
      to.value = at;
      scheduleOnRN(tick);
    },
    onDeactivate: () => {
      "worklet";
      if (!lifted.value) return;
      lifted.value = false;
      const at = to.value;
      dy.value = withSpring(
        rowShift(heights.value, index, index, at),
        LAND,
        () => {
          "worklet";
          if (at === index) from.value = -1;
          else scheduleOnRN(onMove, index, at);
        },
      );
    },
  });

  const place = useAnimatedStyle(() => {
    const lifted = from.value === index;
    const shift =
      from.value === -1
        ? 0
        : lifted
          ? dy.value
          : withSpring(
              rowShift(heights.value, index, from.value, to.value),
              ROOM,
            );
    return {
      transform: [{ translateY: shift + away.value }],
      zIndex: lifted ? 1 : 0,
      elevation: lifted ? elevation.level2 : elevation.level0,
    };
  });

  const face = (
    <>
      <GroupAvatar group={group} size="row" />
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.name,
          { color: colors.onSurface },
        ]}
      >
        {group.name}
      </Text>
    </>
  );
  return (
    <Animated.View
      onLayout={(e) => {
        const { height } = e.nativeEvent.layout;
        heights.modify((all) => {
          "worklet";
          all[index] = height;
          return all;
        });
      }}
      style={[
        styles.row,
        { backgroundColor: colors.surfaceContainerLow },
        place,
      ]}
    >
      {alone && !menu ? (
        <View accessible accessibilityLabel={group.name} style={styles.main}>
          {face}
        </View>
      ) : (
        <>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={group.name}
            accessibilityActions={[
              ...up.map((i) => ({ name: "up", label: i.label })),
              ...down.map((i) => ({ name: "down", label: i.label })),
            ]}
            onAccessibilityAction={(e) => {
              const { actionName } = e.nativeEvent;
              if (actionName === "up") up[0]?.onPress();
              if (actionName === "down") down[0]?.onPress();
            }}
            android_ripple={{
              color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
            }}
            style={styles.main}
          >
            {face}
          </Pressable>
          {!alone ? (
            <GestureDetector gesture={pan}>
              <View
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={styles.handle}
              >
                <Icon name="drag_handle" color={colors.onSurfaceVariant} />
              </View>
            </GestureDetector>
          ) : null}
          <OverflowMenu
            open={open}
            onClose={() => setOpen(false)}
            anchor={styles.menu}
            groups={[...(menu?.(group) ?? []), [...up, ...down]]}
          />
        </>
      )}
    </Animated.View>
  );
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

export function GroupOrderScreen() {
  const { state } = usePlan();
  const snackbar = useSnackbar();
  const ready = state.status === "ready" ? state : null;
  const source = ready?.source;
  const { groupMenu, dialog } = useGroupActions(source?.lines ?? []);
  const bands = useMemo(() => (source ? groupBands(source) : []), [source]);
  const order: OnOrder = (ids, back) => {
    settle(
      (async () => {
        for (const { id, sortOrder } of groupOrderWrites(
          source?.groups ?? [],
          ids,
        ))
          await api.groupsPatch({ params: { id }, body: { sortOrder } });
      })(),
      {
        failed: (e) => {
          haptic("reject");
          back();
          snackbar.show({ message: writeErrorMessage(e) });
        },
      },
    );
  };
  return (
    <GestureHandlerRootView style={styles.root}>
      <Screen title={PS.groups} onBack={goBack}>
        <Actions value={groupMenu}>
          {dialog}
          <Arrival ready={!!source}>
            <ScreenScrollView contentContainerStyle={styles.content}>
              <Arrive index={0}>
                <Button
                  variant="text"
                  icon="add"
                  label={C.newGroup}
                  onPress={() => openGroup("new")}
                />
              </Arrive>
              <GroupOrderList bands={bands} onOrder={order} />
            </ScreenScrollView>
          </Arrival>
        </Actions>
      </Screen>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingBottom: space[8] },
  band: { paddingHorizontal: space[4], marginTop: space[6] },
  container: {
    marginHorizontal: CONTAINER_MARGIN,
    marginTop: space[3],
    borderRadius: corner.large,
  },
  // Each row has the container's fill and corners: lifted, it is a card.
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: corner.large,
  },
  main: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.listOneLine,
    paddingStart: space[2],
    paddingVertical: space[2],
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  handle: {
    width: size.touchTarget,
    minHeight: size.listOneLine,
    alignItems: "center",
    justifyContent: "center",
  },
  menu: { top: size.touchTarget, right: 0, width: size.touchTarget },
});
