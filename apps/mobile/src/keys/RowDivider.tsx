// The hairline under a row of a settings block that comes and goes (a removed
// device, the words' row): the block draws its own between its children
// (settings/SettingsBlock), which would stay while the row leaves. So such a
// row brings its line, and the block is given the group as one child.
import { space } from "@pocket/tokens";
import { StyleSheet, View } from "react-native";
import { useTheme } from "@/ui/theme";

export function RowDivider() {
  const { colors } = useTheme();
  return (
    <View
      testID="settings-divider"
      style={[styles.divider, { backgroundColor: colors.outlineVariant }]}
    />
  );
}

const styles = StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: space[4] },
});
