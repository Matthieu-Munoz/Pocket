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
// `SwipeAction` is that gesture for any row: a pending transfer's _Ignorer_
// (owner round 2, item 9) uses it with a neutral panel, `do_not_disturb_on`
// and its label in `onSurface` on `surfaceContainerHigh`, never red.
//
// Haptics: expo-haptics has no `GESTURE_THRESHOLD_ACTIVATE` / `_DEACTIVATE`,
// so the crossing uses `toggleOn` / `toggleOff`, the nearest semantic pair.
import { motion, space } from "@pocket/tokens";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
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
import { cubicBezier, SWIPE_THRESHOLD, swipeCrossing } from "./detail";
import { TransactionRow, type TransactionRowProps } from "./TransactionRow";

const SCALE_SPRING = springFor(motion.expressive.spatialFast);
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
  onAction: () => void;
  panel?: SwipePanel;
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

  const remove = useCallback(() => {
    if (removing) return;
    setRemoving(true);
    if (reducedMotion) {
      onAction();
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
    setTimeout(onAction, EXIT_HALF * 2);
  }, [removing, reducedMotion, onAction, opacity, height]);

  const exit = useAnimatedStyle(() =>
    removing
      ? { opacity: opacity.value, height: height.value, overflow: "hidden" }
      : { opacity: 1 },
  );

  return (
    <Animated.View style={exit} onLayout={onLayout}>
      <ReanimatedSwipeable
        friction={1}
        overshootRight={false}
        rightThreshold={width > 0 ? width * SWIPE_THRESHOLD : undefined}
        enabled={enabled && width > 0 && !removing}
        renderRightActions={(_progress, translation) => (
          <ActionPanel
            translation={translation}
            width={width}
            reducedMotion={reducedMotion}
            panel={panel}
          />
        )}
        onSwipeableWillOpen={remove}
      >
        {children(remove)}
      </ReanimatedSwipeable>
    </Animated.View>
  );
}

export function SwipeRow({
  onDelete,
  ...row
}: Omit<TransactionRowProps, "onDelete"> & { onDelete: () => void }) {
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
  panel: {
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: space[6],
  },
  content: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
