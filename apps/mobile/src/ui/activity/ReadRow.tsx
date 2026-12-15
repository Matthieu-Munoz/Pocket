// A transaction's read-only detail row (activity.md § Transaction detail):
// icon, label, value; tapping it opens edit mode (when Add edits it). From
// 130 % text (`stacksAt`) the label sits above its value: side by side, at
// 200 % the label's column broke _Description_ mid-word (the 7c walk).
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { ACTIVITY_COPY as C } from "./copy";
import type { DetailRow } from "./detail";

export function ReadRow({
  row,
  onPress,
}: {
  row: DetailRow;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const words = (
    <>
      <Text
        style={[
          textStyle("bodyLarge"),
          stacked ? null : styles.label,
          { color: colors.onSurfaceVariant },
        ]}
      >
        {row.label}
      </Text>
      <Text
        style={[
          textStyle("bodyLarge"),
          stacked ? null : styles.value,
          { color: colors.onSurface },
        ]}
      >
        {row.value}
      </Text>
    </>
  );
  const content = (
    <>
      <Icon name={row.icon} color={colors.onSurfaceVariant} />
      {stacked ? <View style={styles.stacked}>{words}</View> : words}
    </>
  );
  const label = `${row.label}, ${row.value}`;
  // Not editable: a plain view, not a disabled Pressable (TalkBack would say
  // _désactivé_).
  if (!onPress)
    return (
      <View accessible accessibilityLabel={label} style={styles.row}>
        {content}
      </View>
    );
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={C.edit}
      style={styles.row}
    >
      {content}
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.listOneLine,
    paddingHorizontal: space[4],
  },
  label: { flex: 2 },
  value: { flex: 3 },
  stacked: { flex: 1, flexDirection: "column", paddingVertical: space[2] },
});
