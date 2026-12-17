// The top of a sheet a Pocket object opens (pocket-objects § Sheets): its
// title on the content's edge and _Fermer_, in place of the drag handle.
// Dragging the sheet, back and the scrim still dismiss it.
import { size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { IconButton } from "./IconButton";

const CLOSE = "Fermer";

/** Its scrim, a little darker than the other sheets': there is no handle. */
export const SHEET_SCRIM = 0.47;
/** Under its last row, with `SHEET_BOTTOM`. */
export const SHEET_END = space[1];

export function SheetHeader({
  title,
  subtitle,
  onClose,
}: {
  title: string;
  /** What the sheet acts on, when the title doesn't say it. */
  subtitle?: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <View style={styles.words}>
        <Text
          accessibilityRole="header"
          style={[
            textStyle("headlineSmall"),
            styles.title,
            { color: colors.onSurface },
          ]}
        >
          {title}
        </Text>
        {subtitle !== undefined ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon="close"
        label={CLOSE}
        color={colors.onSurfaceVariant}
        onPress={onClose}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: size.touchTarget,
    paddingTop: space[2],
    paddingLeft: space[4],
    // The cross itself on the content's edge, not its target.
    paddingRight: space[2],
  },
  words: { flex: 1 },
  title: { fontSize: 21, lineHeight: 26 },
});
