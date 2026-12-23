// The digits a key just typed or erased, over the amount they belong to
// (06-motion § Typing an amount; Add's figure and the sheets'): typed, they
// rise in; erased, they leave upwards. The figure under it is the exact
// amount from the key's own render: it only leaves the digits that rise to
// this layer. The next key replaces the layer at once, whatever it plays.
import { motion } from "@pocket/tokens";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { EXIT, EXIT_FADE, fadeFor, springFor } from "../motion";

export type AmountEdit = { from: string; to: string };

const FADE = fadeFor(motion.expressive.effectsFast);
const ENTER = springFor(motion.expressive.spatialFast);
const COMMA = {
  ...springFor(motion.standard.spatialFast),
  overshootClamping: true,
};

// Only the decorative layer is replaced. Its completion can't clear a newer
// key and never mutates the draft, announces a value or fires a haptic.
export function MovingSuffix({
  edit,
  reduced,
  onSettled,
  style,
  children,
}: {
  edit: AmountEdit;
  reduced: boolean;
  onSettled: (edit: AmountEdit) => void;
  /** Over the figure, at the same place. */
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const leaving = edit.from.length > edit.to.length;
  const opacity = useSharedValue(leaving ? 1 : 0);
  const y = useSharedValue(leaving ? 0 : motion.offset.arrive);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: reduced ? 0 : y.value }],
  }));
  useEffect(() => {
    const settle = () => onSettled(edit);
    const done = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(settle);
    };
    if (leaving) {
      opacity.value = withTiming(0, EXIT_FADE, done);
      if (!reduced) y.value = withTiming(-motion.offset.arrive, EXIT);
    } else {
      opacity.value = withSpring(1, FADE, reduced ? done : undefined);
      if (!reduced)
        y.value = withSpring(0, edit.to.endsWith(",") ? COMMA : ENTER, done);
    }
    return () => {
      cancelAnimation(y);
      cancelAnimation(opacity);
    };
  }, [edit, leaving, reduced, onSettled, y, opacity]);
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[style, animatedStyle]}
      testID="amount-moving"
    >
      {children}
    </Animated.View>
  );
}

/**
 * The key that made `text` what it is, until its digits have moved; none for
 * the text a field opens with. `filled`: the text is still the amount filled
 * in (`useKeypadAmount`), which goes with the first key: _Effacer_ takes it
 * whole, any other starts anew, a 6 over 68 too.
 */
export function useTypedEdit(
  text: string,
  filled = false,
): [AmountEdit | null, (edit: AmountEdit) => void] {
  const [seen, setSeen] = useState<{
    text: string;
    edit: AmountEdit | null;
    filled: boolean;
  }>({ text, edit: null, filled });
  if (seen.text !== text) {
    const from = seen.text;
    const goesOn = seen.filled
      ? text === ""
      : text.startsWith(from) || from.startsWith(text);
    const edit = { from: goesOn ? from : "", to: text };
    setSeen({ text, edit, filled });
  } else if (seen.filled !== filled) setSeen({ ...seen, filled });
  const settled = useCallback(
    (edit: AmountEdit) =>
      setSeen((s) => (s.edit === edit ? { ...s, edit: null } : s)),
    [],
  );
  return [seen.edit, settled];
}
