// Two choices the cloture-point lock draws as cards rather than chips or
// rings, kept here so no screen builds its own control:
//
// - `ToneTile`: Point's _Ranger dans_ tiles
//   (`check-in.chip.assign-a-line-to-an-unplanned-transaction`): a button in
//   the line's group colour (container, its content in onContainer).
// - `ChoiceCard`: Clôture's pots and _En décembre_
//   (`close.radio.choose-what-happens-to-the-leftover`): a radio drawn as a
//   card, the chosen one ringed in primary at the focused field's width.
//
// Both press with the platform ripple in their own content colour at the
// pressed state layer (`motion.stateLayer.pressed`), no press-down: the
// slip and the pot's level are what move (their screens own that motion),
// so a tap never waits on the card. The chosen card's ring fades in as the
// other's fades out, with a tick. Pocket's focus ring for the keyboard.
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, type Ref, useEffect } from "react";
import {
  type HostInstance,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { fadeFor } from "../motion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { RingPressable } from "./RingPressable";

const RING_FADE = fadeFor(motion.expressive.effectsFast);

/** The state layer a card's ripple draws, in its content colour. */
function ripple(content: string) {
  return { color: withOpacity(content, motion.stateLayer.pressed) };
}

export function ToneTile({
  tone,
  label,
  onPress,
  testID,
  children,
}: {
  tone: { container: string; onContainer: string };
  /** What TalkBack hears: the line and what it has left. */
  label: string;
  onPress: () => void;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <RingPressable
      ring={{ radius: corner.medium, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={ripple(tone.onContainer)}
      style={[styles.tile, { backgroundColor: tone.container }]}
      testID={testID}
    >
      {children}
    </RingPressable>
  );
}

export function ChoiceCard({
  selected,
  label,
  radius,
  border = "transparent",
  onPress,
  ref,
  style,
  testID,
  children,
}: {
  selected: boolean;
  label: string;
  radius: number;
  /** The resting border (transparent unless the lock draws one). */
  border?: string;
  onPress: () => void;
  ref?: Ref<HostInstance | null>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const chosen = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    chosen.value = withSpring(selected ? 1 : 0, RING_FADE);
  }, [selected, chosen]);
  const ringed = useAnimatedStyle(() => ({ opacity: chosen.value }));
  const resting = useAnimatedStyle(() => ({ opacity: 1 - chosen.value }));
  const width = selected ? size.fieldBorderFocus : size.fieldBorder;
  // Over the border's own room, which holds the content where it was.
  const edge = {
    position: "absolute",
    top: -width,
    left: -width,
    right: -width,
    bottom: -width,
    borderRadius: radius,
  } as const;
  return (
    <RingPressable
      ref={ref as Ref<HostInstance>}
      ring={{ radius, inside: true }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={() => {
        if (!selected) haptic("segmentTick");
        onPress();
      }}
      android_ripple={ripple(colors.onSurface)}
      style={[
        style,
        {
          borderRadius: radius,
          borderColor: "transparent",
          borderWidth: width,
        },
      ]}
      testID={testID}
    >
      <Animated.View
        testID="choice-border"
        pointerEvents="none"
        style={[
          edge,
          { borderColor: border, borderWidth: size.fieldBorder },
          resting,
        ]}
      />
      <Animated.View
        testID="choice-ring"
        pointerEvents="none"
        style={[
          edge,
          { borderColor: colors.primary, borderWidth: size.fieldBorderFocus },
          ringed,
        ]}
      />
      {children}
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    minHeight: size.touchTarget + space["1half"],
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[2] + space.half,
    paddingVertical: space[1],
    borderRadius: corner.medium,
  },
});
