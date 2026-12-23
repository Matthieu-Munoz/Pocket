// The curated icons as a grid of radio cells, a row per theme (07-iconography
// § Group icons, patterns § Pickers, Icon): 48dp cells named in French from
// @pocket/shared, the selected one on `secondaryContainer`. Groups and pots.
import { GROUP_ICON_THEMES, groupIconLabel } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { FocusRing, useKeyboardFocus } from "../system/FocusRing";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { PickFill } from "./PickFill";

const SELECTED = "sélectionnée";

export function IconGrid({
  legend,
  value,
  onChange,
  heading = true,
  inherit,
}: {
  legend: string;
  /** The chosen icon; null while `inherit` is the choice. */
  value: string | null;
  onChange: (icon: string) => void;
  /** The legend drawn as a heading; off under a sheet's title that says it. */
  heading?: boolean;
  /**
   * A line's picker (D14.6): a first cell for no icon of its own, drawn
   * with the group's and named `label` (_Celle du groupe_).
   */
  inherit?: { icon: string; label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.root}
      accessibilityRole="radiogroup"
      accessibilityLabel={legend}
    >
      {heading ? (
        <Text
          accessibilityRole="header"
          style={[textStyle("titleSmall"), { color: colors.onSurface }]}
        >
          {legend}
        </Text>
      ) : null}
      {inherit ? (
        <View style={styles.theme}>
          <Text
            style={[
              textStyle("labelMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {inherit.label}
          </Text>
          <View style={styles.grid}>
            <IconCell
              icon={inherit.icon}
              name={`${inherit.label}, ${groupIconLabel(inherit.icon)}`}
              selected={value === null}
              onPress={inherit.onPress}
            />
          </View>
        </View>
      ) : null}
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
            {theme.icons.map((icon) => (
              <IconCell
                key={icon}
                icon={icon}
                selected={value === icon}
                onPress={() => onChange(icon)}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function IconCell({
  icon,
  name,
  selected,
  onPress,
}: {
  icon: Parameters<typeof groupIconLabel>[0];
  /** What TalkBack says; the icon's name by default. */
  name?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { focused, focusProps } = useKeyboardFocus();
  const label = name ?? groupIconLabel(icon);
  return (
    <Pressable
      {...focusProps}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={selected ? `${label}, ${SELECTED}` : label}
      onPress={() => {
        if (!selected) haptic("segmentTick");
        onPress();
      }}
      style={styles.cell}
    >
      <Icon name={icon as SymbolName} color={colors.onSurfaceVariant} />
      <PickFill
        picked={selected}
        style={[styles.picked, { backgroundColor: colors.secondaryContainer }]}
      >
        <Icon name={icon as SymbolName} color={colors.onSecondaryContainer} />
      </PickFill>
      {focused ? <FocusRing radius={corner.full} /> : null}
    </Pressable>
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
  picked: {
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
