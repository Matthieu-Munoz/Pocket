// The curated icons as a grid of radio cells, a row per theme (07-iconography
// § Group icons, patterns § Pickers, Icon): 48dp cells named in French from
// @pocket/shared, the selected one on `secondaryContainer`. Groups and pots.
import { GROUP_ICON_THEMES, groupIconLabel } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";

const SELECTED = "sélectionnée";

export function IconGrid({
  legend,
  value,
  onChange,
}: {
  legend: string;
  value: string;
  onChange: (icon: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.root}
      accessibilityRole="radiogroup"
      accessibilityLabel={legend}
    >
      <Text
        accessibilityRole="header"
        style={[textStyle("titleSmall"), { color: colors.onSurface }]}
      >
        {legend}
      </Text>
      {GROUP_ICON_THEMES.map((theme) => (
        <View key={theme.theme} style={styles.theme}>
          <Text
            style={[
              textStyle("labelMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {theme.label}
          </Text>
          <View style={styles.grid}>
            {theme.icons.map((icon) => {
              const selected = value === icon;
              const label = groupIconLabel(icon);
              return (
                <Pressable
                  key={icon}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={
                    selected ? `${label}, ${SELECTED}` : label
                  }
                  onPress={() => onChange(icon)}
                  style={[
                    styles.cell,
                    selected
                      ? { backgroundColor: colors.secondaryContainer }
                      : null,
                  ]}
                >
                  <Icon
                    name={icon as SymbolName}
                    color={
                      selected
                        ? colors.onSecondaryContainer
                        : colors.onSurfaceVariant
                    }
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  theme: { gap: space[1] },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    width: size.touchTarget,
    height: size.touchTarget,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
