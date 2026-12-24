// A transaction row that deletes (patterns § Deleting; 06-motion-haptics):
// swiped end to start, the row uncovers a `surfaceContainerHighest` panel
// with `delete` at its end (no red near money). Past 40 % of the row's width
// the icon grows to `scale.swipeThreshold` (`spatial.fast`) with a haptic,
// and a release deletes; back under, it shrinks with the opposite haptic. A
// deleted row fades, then its height collapses (`exit`, 150 ms in all), and
// the snackbar offers _Annuler_. TalkBack's custom action _Supprimer_ does
// the same without the gesture (R30). Under _Remove animations_ the row
// only fades.
//
// The gesture is ours (swipe-gesture.ts): a row moves only for a clearly
// sideways finger, so a vertical or diagonal scroll always scrolls, and it
// acts only where the finger is at release, whatever its speed. Another
// finger, or the list taking the touch, puts the row back.
//
// A month has hundreds of rows, so one that nobody touches is drawn once and
// holds little: the panel comes as the row takes the finger, the
// exit's style with the first removal (`StateLayer` says what they cost).
//
// Haptics: expo-haptics has no `GESTURE_THRESHOLD_ACTIVATE` / `_DEACTIVATE`,
// so the crossing uses `toggleOn` / `toggleOff`, the nearest semantic pair.
import type { Id } from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import {
  GestureDetector,
  GestureStateManager,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { EXIT, EXIT_FADE, springFor, timingFor } from "../motion";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { swipeCrossing } from "./detail";
import { OperationMenu } from "./OperationMenu";
import { actsAt, claimOf, offsetOf } from "./swipe-gesture";
import { TransactionRow, type TransactionRowProps } from "./TransactionRow";

const SCALE_SPRING = springFor(motion.expressive.spatialFast);
/** The row's way back, or the rest of its way out: no overshoot. */
const ROW_SPRING = {
  ...springFor(motion.standard.spatialFast),
  overshootClamping: true,
};
/** The fade, then the collapse: half of `exit` each. */
const EXIT_HALF = EXIT.duration / 2;
const HALF = timingFor({
  duration: EXIT_HALF,
  easing: motion.web.exit.easing,
});

function crossed(kind: "activate" | "deactivate") {
  haptic(kind === "activate" ? "toggleOn" : "toggleOff");
}

/**
 * A row swiped end to start past the threshold runs `onAction` after its
 * exit. `children` gets `remove`, the same exit then `onAction`, for the
 * row's custom action. `enabled: false` turns the gesture off (offline).
 */
export function SwipeAction({
  onAction,
  enabled = true,
  children,
}: {
  onAction: (restore: () => void) => void;
  enabled?: boolean;
  children: (remove: () => void) => ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const [removing, setRemoving] = useState(false);
  /** Whether it has been removed, a refusal or _Annuler_ since or not. */
  const [left, setLeft] = useState(false);
  /** Whether it has moved under a finger. */
  const [swiped, setSwiped] = useState(false);
  // For the gesture alone: known, it draws no row again. 0: not laid out.
  const width = useSharedValue(0);
  const rowHeight = useRef(0);
  const height = useSharedValue(0);
  const opacity = useSharedValue(1);

  const onLayout = (e: LayoutChangeEvent) => {
    width.value = e.nativeEvent.layout.width;
    if (!removing) rowHeight.current = e.nativeEvent.layout.height;
  };

  const acted = useSharedValue(false);
  const offset = useSharedValue(0);
  // A refused local write, or its undo, leaves the same keyed row mounted. Give its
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
    setLeft(true);
    height.value = rowHeight.current;
    if (reducedMotion) {
      opacity.value = withTiming(0, EXIT_FADE);
    } else {
      opacity.value = withTiming(0, HALF);
      height.value = withSequence(
        withTiming(rowHeight.current, HALF),
        withTiming(0, HALF),
      );
    }
    // The action runs from a JS timer at the end of the exit, not from the
    // animation's completion callback: on the emulator that callback never
    // reached JS, so the row collapsed and nothing was deleted.
    setTimeout(() => {
      // Its room goes with it: the list has no more of it to put away.
      height.value = 0;
      onAction(restore);
    }, EXIT.duration);
  }, [removing, reducedMotion, onAction, opacity, height, restore]);

  // Where the finger came down, how far it is from there (dp), whether the
  // row has the touch, and the row's own offset.
  const start = useSharedValue({ x: 0, y: 0 });
  const finger = useSharedValue(0);
  const claimed = useSharedValue(false);

  const pan = usePanGesture({
    enabled: enabled && !removing,
    manualActivation: true,
    onTouchesDown: (e) => {
      "worklet";
      const touch = e.allTouches[0];
      if (e.numberOfTouches > 1 || !touch || width.value === 0) {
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
        scheduleOnRN(setSwiped, true);
        GestureStateManager.activate(e.handlerTag);
      }
      finger.value = dx;
      offset.value = offsetOf(dx, width.value);
    },
    onDeactivate: (e) => {
      "worklet";
      if (e.canceled || !actsAt(finger.value, width.value)) return;
      acted.value = true;
      offset.value = reducedMotion
        ? -width.value
        : withSpring(-width.value, ROW_SPRING);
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
    <Animated.View style={left ? exit : null} onLayout={onLayout}>
      <GestureDetector gesture={pan}>
        <View style={styles.swiped}>
          <View pointerEvents="none" style={styles.under}>
            {swiped ? (
              <DeletePanel
                translation={offset}
                width={width}
                reducedMotion={reducedMotion}
              />
            ) : null}
          </View>
          <Animated.View style={moving}>{children(remove)}</Animated.View>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

/** The menu under the row's end, as Plan's rows have it. */
export const ROW_MENU = {
  right: 0,
  top: size.touchTarget,
  width: size.touchTarget,
};

/**
 * An operation's row in a list: swiped it deletes; held, it opens the
 * operation's menu when `operation` names it (`OperationMenu`), which
 * TalkBack offers as _Plus d’actions_.
 */
export function SwipeRow({
  onDelete,
  operation,
  hide,
  ...row
}: Omit<TransactionRowProps, "onDelete" | "onMore"> & {
  onDelete: (restore: () => void) => void;
  operation?: Id;
  /** The line, account or pot whose page this is. */
  hide?: Id;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <SwipeAction onAction={onDelete}>
      {(remove) => (
        <>
          <TransactionRow
            {...row}
            onDelete={remove}
            onMore={operation ? () => setOpen(true) : undefined}
          />
          {open && operation ? (
            <OperationMenu
              id={operation}
              hide={hide}
              anchor={ROW_MENU}
              onDelete={remove}
              onClose={close}
            />
          ) : null}
        </>
      )}
    </SwipeAction>
  );
}

type Swiped = {
  translation: SharedValue<number>;
  width: SharedValue<number>;
  reducedMotion: boolean;
};

function DeletePanel(swiped: Swiped) {
  const { translation } = swiped;
  const { colors } = useTheme();
  // Nothing under a row at rest: it would show through one that fades in.
  const under = useAnimatedStyle(() => ({
    opacity: translation.value === 0 ? 0 : 1,
  }));
  return (
    // TalkBack offers _Supprimer_ on the row, once.
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.panel,
        { backgroundColor: colors.surfaceContainerHighest },
        under,
      ]}
    >
      <DeleteIcon {...swiped} />
    </Animated.View>
  );
}

function DeleteIcon({ translation, width, reducedMotion }: Swiped) {
  const { colors } = useTheme();
  const armed = useSharedValue(0);
  useAnimatedReaction(
    () => translation.value,
    (now, before) => {
      const crossing = swipeCrossing(before ?? 0, now, width.value);
      if (crossing === null) return;
      armed.value = crossing === "activate" ? 1 : 0;
      scheduleOnRN(crossed, crossing);
    },
    // No dependency list: native ignores it (and warns).
  );
  const icon = useAnimatedStyle(() => {
    const target = armed.value === 1 ? motion.scale.swipeThreshold : 1;
    return {
      transform: [
        { scale: reducedMotion ? target : withSpring(target, SCALE_SPRING) },
      ],
    };
  });
  return (
    <Animated.View style={icon}>
      <Icon name="delete" color={colors.onSurfaceVariant} />
    </Animated.View>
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
    width: "100%",
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: space[6],
  },
});
