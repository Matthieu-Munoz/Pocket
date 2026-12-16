// A transaction row that deletes (patterns § Deleting; 06-motion-haptics):
// swiped end to start, the row uncovers a `surfaceContainerHighest` panel
// with `delete` at its end (no red near money). Past 40 % of the row's width
// the icon grows to `scale.swipeThreshold` (`spatial.fast`) with a haptic,
// and a release deletes; back under, it shrinks with the opposite haptic. A
// deleted row fades, then its height collapses (`exit`, 150 ms in all), and
// the snackbar offers _Annuler_. TalkBack's custom action _Supprimer_ does
// the same without the gesture (R30). Under _Remove animations_ the row
// simply goes.
//
// The gesture is ours (swipe-gesture.ts): a row moves only for a clearly
// sideways finger, so a vertical or diagonal scroll always scrolls, and it
// acts only where the finger is at release, whatever its speed. Another
// finger, or the list taking the touch, puts the row back.
//
// `SwipeAction` is that gesture for any row: a pending transfer's _Ignorer_
// (owner round 2, item 9) uses it with a neutral panel, `do_not_disturb_on`
// and its label in `onSurface` on `surfaceContainerHigh`, never red.
//
// Haptics: expo-haptics has no `GESTURE_THRESHOLD_ACTIVATE` / `_DEACTIVATE`,
// so the crossing uses `toggleOn` / `toggleOff`, the nearest semantic pair.
import { motion, space } from "@pocket/tokens";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import {
  GestureDetector,
  GestureStateManager,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { cubicBezier, swipeCrossing } from "./detail";
import { actsAt, claimOf, offsetOf } from "./swipe-gesture";
import { TransactionRow, type TransactionRowProps } from "./TransactionRow";

const SCALE_SPRING = springFor(motion.expressive.spatialFast);
/** The row's way back, or the rest of its way out: no overshoot. */
const ROW_SPRING = {
  ...springFor(motion.standard.spatialFast),
  overshootClamping: true,
};
const EXIT_EASING = Easing.bezier(...cubicBezier(motion.web.exit.easing));
/** The fade, then the collapse: half of `exit` each. */
const EXIT_HALF = motion.web.exit.duration / 2;

function crossed(kind: "activate" | "deactivate") {
  haptic(kind === "activate" ? "toggleOn" : "toggleOff");
}

/**
 * What the swipe uncovers. `delete` (Activity): `delete` in
 * `onSurfaceVariant` on `surfaceContainerHighest`. `neutral`: the icon and
 * its label in `onSurface` on `surfaceContainerHigh`.
 */
export type SwipePanel =
  | { tone: "delete" }
  | { tone: "neutral"; icon: SymbolName; label: string };

const DELETE_PANEL: SwipePanel = { tone: "delete" };

/**
 * A row swiped end to start past the threshold runs `onAction` after its
 * exit. `children` gets `remove`, the same exit then `onAction`, for the
 * row's custom action. `enabled: false` turns the gesture off (offline).
 */
export function SwipeAction({
  onAction,
  panel = DELETE_PANEL,
  enabled = true,
  children,
}: {
  onAction: (restore: () => void) => void;
  panel?: SwipePanel | null;
  enabled?: boolean;
  children: (remove: () => void) => ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [removing, setRemoving] = useState(false);
  const rowHeight = useRef(0);
  const height = useSharedValue(0);
  const opacity = useSharedValue(1);

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
    if (!removing) rowHeight.current = e.nativeEvent.layout.height;
  };

  const acted = useSharedValue(false);
  const offset = useSharedValue(0);
  // A refused local write leaves the same keyed row mounted. Give its
  // gesture and TalkBack action back without replacing the focus target.
  const restore = useCallback(() => {
    acted.value = false;
    offset.value = 0;
    opacity.value = 1;
    height.value = rowHeight.current;
    setRemoving(false);
  }, [acted, offset, opacity, height]);

  const remove = useCallback(() => {
    if (removing) return;
    setRemoving(true);
    if (reducedMotion) {
      onAction(restore);
      return;
    }
    height.value = rowHeight.current;
    opacity.value = withTiming(0, {
      duration: EXIT_HALF,
      easing: EXIT_EASING,
    });
    height.value = withSequence(
      withTiming(rowHeight.current, { duration: EXIT_HALF }),
      withTiming(0, { duration: EXIT_HALF, easing: EXIT_EASING }),
    );
    // The action runs from a JS timer at the end of the exit, not from the
    // animation's completion callback: on the emulator that callback never
    // reached JS, so the row collapsed and nothing was deleted.
    setTimeout(() => onAction(restore), EXIT_HALF * 2);
  }, [removing, reducedMotion, onAction, opacity, height, restore]);

  // Where the finger came down, how far it is from there (dp), whether the
  // row has the touch, and the row's own offset.
  const start = useSharedValue({ x: 0, y: 0 });
  const finger = useSharedValue(0);
  const claimed = useSharedValue(false);

  const pan = usePanGesture({
    enabled: enabled && width > 0 && !removing,
    manualActivation: true,
    onTouchesDown: (e) => {
      "worklet";
      const touch = e.allTouches[0];
      if (e.numberOfTouches > 1 || !touch) {
        finger.value = 0;
        GestureStateManager.fail(e.handlerTag);
        return;
      }
      start.value = { x: touch.absoluteX, y: touch.absoluteY };
      finger.value = 0;
      claimed.value = false;
      acted.value = false;
    },
    onTouchesMove: (e) => {
      "worklet";
      const touch = e.allTouches[0];
      // Some streams report a second contact in the move batch. Never
      // retain the armed displacement if the original finger was lost.
      if (e.numberOfTouches !== 1 || !touch) {
        finger.value = 0;
        GestureStateManager.fail(e.handlerTag);
        return;
      }
      const dx = touch.absoluteX - start.value.x;
      if (!claimed.value) {
        const claim = claimOf(dx, touch.absoluteY - start.value.y);
        if (claim === "scroll") GestureStateManager.fail(e.handlerTag);
        if (claim !== "row") return;
        claimed.value = true;
        GestureStateManager.activate(e.handlerTag);
      }
      finger.value = dx;
      offset.value = offsetOf(dx, width);
    },
    onDeactivate: (e) => {
      "worklet";
      if (e.canceled || !actsAt(finger.value, width)) return;
      acted.value = true;
      offset.value = reducedMotion ? -width : withSpring(-width, ROW_SPRING);
      scheduleOnRN(remove);
    },
    onFinalize: () => {
      "worklet";
      claimed.value = false;
      if (acted.value || offset.value === 0) return;
      offset.value = reducedMotion ? 0 : withSpring(0, ROW_SPRING);
    },
  });
  const moving = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  const exit = useAnimatedStyle(() =>
    removing
      ? { opacity: opacity.value, height: height.value, overflow: "hidden" }
      : { opacity: 1 },
  );

  return (
    <Animated.View style={exit} onLayout={onLayout}>
      <GestureDetector gesture={pan}>
        <View style={styles.swiped}>
          <View pointerEvents="none" style={styles.under}>
            {panel && (
              <ActionPanel
                translation={offset}
                width={width}
                reducedMotion={reducedMotion}
                panel={panel}
              />
            )}
          </View>
          <Animated.View style={moving}>{children(remove)}</Animated.View>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

export function SwipeRow({
  onDelete,
  ...row
}: Omit<TransactionRowProps, "onDelete"> & {
  onDelete: (restore: () => void) => void;
}) {
  return (
    <SwipeAction onAction={onDelete}>
      {(remove) => <TransactionRow {...row} onDelete={remove} />}
    </SwipeAction>
  );
}

/** The panel the swipe uncovers: full width, its icon (and label) at the trailing edge. */
export function ActionPanel({
  translation,
  width,
  reducedMotion,
  panel,
}: {
  translation: SharedValue<number>;
  width: number;
  reducedMotion: boolean;
  panel: SwipePanel;
}) {
  const { colors } = useTheme();
  const armed = useSharedValue(0);
  useAnimatedReaction(
    () => translation.value,
    (now, before) => {
      const crossing = swipeCrossing(before ?? 0, now, width);
      if (crossing === null) return;
      armed.value = crossing === "activate" ? 1 : 0;
      scheduleOnRN(crossed, crossing);
    },
    // No dependency list: native ignores it (and warns); the worklet is
    // rebuilt with the current `width` on every render.
  );
  const icon = useAnimatedStyle(() => {
    const target = armed.value === 1 ? motion.scale.swipeThreshold : 1;
    return {
      transform: [
        { scale: reducedMotion ? target : withSpring(target, SCALE_SPRING) },
      ],
    };
  });
  const neutral = panel.tone === "neutral";
  const content = neutral ? colors.onSurface : colors.onSurfaceVariant;
  return (
    // Out of TalkBack (MP-P3): the row's custom action says _Ignorer_ or
    // _Supprimer_ once; the uncovered panel would be a stray stop.
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.panel,
        {
          width,
          backgroundColor: neutral
            ? colors.surfaceContainerHigh
            : colors.surfaceContainerHighest,
        },
      ]}
    >
      <View style={styles.content}>
        <Animated.View style={icon}>
          <Icon name={neutral ? panel.icon : "delete"} color={content} />
        </Animated.View>
        {neutral ? (
          <Text style={[textStyle("labelLarge"), { color: content }]}>
            {panel.label}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  swiped: { overflow: "hidden" },
  under: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row-reverse",
    overflow: "hidden",
  },
  panel: {
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: space[6],
  },
  content: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
