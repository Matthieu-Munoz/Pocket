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
// so a tap never waits on the card. Pocket's focus ring for the keyboard.
import { corner, motion, size, space } from "@pocket/tokens";
import type { ReactNode, Ref } from "react";
import {
  type HostInstance,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { RingPressable } from "./RingPressable";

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
  return (
    <RingPressable
      ref={ref as Ref<HostInstance>}
      ring={{ radius, inside: true }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={ripple(colors.onSurface)}
      style={[
        style,
        {
          borderRadius: radius,
          borderColor: selected ? colors.primary : border,
          borderWidth: selected ? size.fieldBorderFocus : size.fieldBorder,
        },
      ]}
      testID={testID}
    >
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
