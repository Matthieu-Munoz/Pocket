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
// Haptics: expo-haptics has no `GESTURE_THRESHOLD_ACTIVATE` / `_DEACTIVATE`,
// so the crossing uses `toggleOn` / `toggleOff`, the nearest semantic pair.
import { motion, space } from "@pocket/tokens";
import { useCallback, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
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
import { springFor } from "../motion";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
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

export function SwipeRow({
  onDelete,
  ...row
}: Omit<TransactionRowProps, "onDelete"> & { onDelete: () => void }) {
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
      onDelete();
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
    // The delete runs from a JS timer at the end of the exit, not from the
    // animation's completion callback: on the emulator that callback never
    // reached JS, so the row collapsed and nothing was deleted.
    setTimeout(onDelete, EXIT_HALF * 2);
  }, [removing, reducedMotion, onDelete, opacity, height]);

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
        enabled={width > 0 && !removing}
        renderRightActions={(_progress, translation) => (
          <DeletePanel
            translation={translation}
            width={width}
            reducedMotion={reducedMotion}
          />
        )}
        onSwipeableWillOpen={remove}
      >
        <TransactionRow {...row} onDelete={remove} />
      </ReanimatedSwipeable>
    </Animated.View>
  );
}

/** The panel the swipe uncovers: full width, `delete` at the trailing edge. */
function DeletePanel({
  translation,
  width,
  reducedMotion,
}: {
  translation: SharedValue<number>;
  width: number;
  reducedMotion: boolean;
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
  return (
    <View
      style={[
        styles.panel,
        { width, backgroundColor: colors.surfaceContainerHighest },
      ]}
    >
      <Animated.View style={icon}>
        <Icon name="delete" color={colors.onSurfaceVariant} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: space[6],
  },
});
