// A row that leads to what its figure counts (Rapports, Clôture en détail):
// the same look, a press more. Without somewhere to go it is read as before.
import { corner } from "@pocket/tokens";
import type { ReactNode } from "react";
import {
  type PressableProps,
  type StyleProp,
  View,
  type ViewStyle,
} from "react-native";
import { RingPressable } from "../system/RingPressable";

export function LeadingRow({
  onPress,
  label,
  style,
  testID,
  hitSlop,
  children,
}: {
  onPress: (() => void) | null;
  /** Said for the row; its own words without one. */
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** For a row of one line: its target past its words. */
  hitSlop?: PressableProps["hitSlop"];
  children: ReactNode;
}) {
  return onPress ? (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={style}
      testID={testID}
      hitSlop={hitSlop}
    >
      {children}
    </RingPressable>
  ) : (
    <View accessible accessibilityLabel={label} style={style} testID={testID}>
      {children}
    </View>
  );
}
