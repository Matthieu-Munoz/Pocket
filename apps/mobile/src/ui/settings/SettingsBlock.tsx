// _Réglages_' grouped blocks (settings.md § Android layout; system-components
// § Lists, § Dividers): a `titleSmall` section header, then a block on
// `surfaceContainerLow` with `corner.large`, its rows separated by inset
// hairlines. Rows have no trailing chevron: the value under the label says
// what a tap changes. A disabled row (offline) keeps its value and says
// _Disponible en ligne_ under it.
import { LoadingIndicator } from "@expo/ui/jetpack-compose";
import { size as sized } from "@expo/ui/jetpack-compose/modifiers";
import { corner, motion, size, space } from "@pocket/tokens";
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { PocketHost } from "../system/PocketHost";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

export function SettingsSection({
  title,
  children,
}: {
  /** None for the version block, which has no header. */
  title?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      {title ? (
        <Text
          accessibilityRole="header"
          style={[
            textStyle("titleSmall"),
            styles.sectionTitle,
            { color: colors.onSurface },
          ]}
        >
          {title}
        </Text>
      ) : null}
      <SettingsBlock>{children}</SettingsBlock>
    </View>
  );
}

/** The block: rows on `surfaceContainerLow`, an inset hairline between two. */
export function SettingsBlock({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View
      style={[styles.block, { backgroundColor: colors.surfaceContainerLow }]}
    >
      {rows.map((row, i) => (
        // Children.toArray gives every element its own key.
        <Fragment key={isValidElement(row) ? row.key : String(row)}>
          {i > 0 ? (
            <View
              testID="settings-divider"
              style={[
                styles.divider,
                { backgroundColor: colors.outlineVariant },
              ]}
            />
          ) : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export type SettingsRowProps = {
  label: string;
  /** The second line: what the row is set to. */
  value?: string | null;
  /** The whole row as the screen reader says it (_Début du mois, le 5._). */
  spoken?: string;
  /** A leading icon (the export rows' `download`). */
  icon?: SymbolName;
  /** Progress in place of the icon (an export running). */
  busy?: boolean;
  /** A line under the value (_Préparation de l’export…_). */
  note?: string | null;
  /** Offline: the row can't act; `disabledNote` under it. */
  disabled?: boolean;
  disabledNote?: string;
  onPress?: () => void;
  testID?: string;
  /** A native menu anchored to the row (inside it, as the select field does: touches still reach the row). */
  anchored?: ReactNode;
};

export function SettingsRow({
  label,
  value,
  spoken,
  icon,
  busy = false,
  note,
  disabled = false,
  disabledNote,
  onPress,
  testID,
  anchored,
}: SettingsRowProps) {
  const theme = useTheme();
  const { colors } = theme;
  const fade = (color: string) =>
    disabled ? withOpacity(color, motion.stateLayer.disabledContent) : color;
  const lines = [value, note, disabled ? disabledNote : null].filter(
    (l): l is string => Boolean(l),
  );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spoken ?? [label, ...lines].join(", ")}
      accessibilityState={{ disabled, busy }}
      disabled={disabled || !onPress}
      onPress={onPress}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      style={[styles.row, lines.length > 0 ? styles.twoLine : styles.oneLine]}
    >
      {icon ? (
        <View style={styles.leading}>
          {busy ? (
            // Expo UI's indicator at the icon's size (system-components
            // § Progress and loading), in place of the icon.
            <View testID="settings-row-progress" style={styles.progress}>
              <PocketHost style={styles.progress}>
                <LoadingIndicator
                  color={colors.primary}
                  modifiers={[sized(size.icon, size.icon)]}
                />
              </PocketHost>
            </View>
          ) : (
            <Icon name={icon} color={fade(colors.onSurfaceVariant)} />
          )}
        </View>
      ) : null}
      <View style={styles.text}>
        <Text
          style={[textStyle("bodyLarge"), { color: fade(colors.onSurface) }]}
        >
          {label}
        </Text>
        {lines.map((line) => (
          <Text
            key={line}
            accessibilityLiveRegion={line === note ? "polite" : undefined}
            style={[
              textStyle("bodyMedium"),
              {
                color:
                  line === value
                    ? fade(colors.onSurfaceVariant)
                    : colors.onSurfaceVariant,
              },
            ]}
          >
            {line}
          </Text>
        ))}
      </View>
      {anchored}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  progress: { width: size.icon, height: size.icon },
  section: { gap: space[2] },
  sectionTitle: { paddingHorizontal: space[4], paddingTop: space[2] },
  block: {
    borderRadius: corner.large,
    overflow: "hidden",
    marginHorizontal: space[4],
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: space[4],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  oneLine: { minHeight: size.listOneLine },
  twoLine: { minHeight: size.listTwoLine },
  leading: {
    width: size.icon,
    height: size.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
