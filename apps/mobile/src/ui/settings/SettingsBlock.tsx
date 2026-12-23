// _Réglages_' grouped blocks (settings.md § Android layout; system-components
// § Lists, § Dividers): a `titleSmall` section header, then a block on
// `surfaceContainerLow` with `corner.large`, its rows separated by inset
// hairlines. Rows have no trailing chevron: the value under the label says
// what a tap changes. A disabled row (offline) keeps its value and says
// _Disponible en ligne_ under it. A row comes and goes with its divider
// (`RowMotion`: opened and closed by the person, faded by anything else), a
// note opens under its row, and what a row says or shows cross-fades.
import { LoadingIndicator } from "@expo/ui/jetpack-compose";
import { size as sized } from "@expo/ui/jetpack-compose/modifiers";
import { NBSP } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { CrossFade } from "../system/CrossFade";
import { Icon, type SymbolName } from "../system/Icon";
import { PocketHost } from "../system/PocketHost";
import { Pressable } from "../system/Pressable";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

export function SettingsSection({
  title,
  own,
  children,
}: {
  /** None for the version block, which has no header. */
  title?: string;
  /** Whose doing a row's coming or going is (`RowMotion`). */
  own?: boolean;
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
      <SettingsBlock own={own}>{children}</SettingsBlock>
    </View>
  );
}

/**
 * The inset hairline between two rows. The block draws it with each row and
 * takes it away with it; for a group of rows given to it as one child.
 */
export function SettingsDivider() {
  const { colors } = useTheme();
  return (
    <View
      testID="settings-divider"
      style={[styles.divider, { backgroundColor: colors.outlineVariant }]}
    />
  );
}

/** A dialog or a sheet a section holds beside its rows. */
const isDialog = (child: ReactNode) =>
  isValidElement<{ onClose?: unknown }>(child) &&
  child.props.onClose !== undefined;

/** The block: rows on `surfaceContainerLow`, an inset hairline between two. */
export function SettingsBlock({
  own,
  children,
}: {
  own?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const all = Children.toArray(children).filter(Boolean);
  const rows = all.filter((child) => !isDialog(child));
  return (
    <View
      style={[styles.block, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <RowMotion scope="block" own={own}>
        {rows.map((row, i) => (
          // Children.toArray gives every element its own key.
          <View key={isValidElement(row) ? row.key : String(row)}>
            {i > 0 ? <SettingsDivider /> : null}
            {row}
          </View>
        ))}
      </RowMotion>
      {/* No row, so no exit of its own: closed, it is gone at once. */}
      {all.filter(isDialog)}
    </View>
  );
}

export type SettingsRowProps = {
  label: string;
  /** The second line: what the row is set to. */
  value?: string | null;
  /** The value is still to come: its line is kept, and the row does nothing. */
  waiting?: boolean;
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
  waiting = false,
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
  const offline = disabled && disabledNote ? disabledNote : null;
  const valueColor = fade(colors.onSurfaceVariant);
  const twoLine = Boolean(value) || waiting || offline !== null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spoken ?? [label, ...lines].join(", ")}
      accessibilityState={{ disabled, busy: busy || waiting }}
      disabled={disabled || waiting || !onPress}
      onPress={onPress}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      style={[styles.row, twoLine ? styles.twoLine : styles.oneLine]}
    >
      {icon ? (
        <View style={styles.leading}>
          <CrossFade quiet value={busy ? "busy" : icon}>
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
          </CrossFade>
        </View>
      ) : null}
      <View style={styles.text}>
        <Text
          style={[textStyle("bodyLarge"), { color: fade(colors.onSurface) }]}
        >
          {label}
        </Text>
        <RowMotion scope="value" own={false}>
          {value || waiting ? (
            <CrossFade key="value" quiet value={value ?? ""}>
              <Text style={[textStyle("bodyMedium"), { color: valueColor }]}>
                {value || NBSP}
              </Text>
            </CrossFade>
          ) : null}
        </RowMotion>
        <Reveal open={Boolean(note)}>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {note}
          </Text>
        </Reveal>
        <RowMotion scope="offline" own={false}>
          {offline ? (
            <Text
              key="offline"
              style={[
                textStyle("bodyMedium"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {offline}
            </Text>
          ) : null}
        </RowMotion>
      </View>
      {twoLine ? null : (
        // With a note alone, the row grows to two lines' height as it opens.
        <View style={styles.room}>
          <View style={styles.firstLine} />
          <Reveal open={Boolean(note)}>
            <View style={styles.secondLine} />
          </Reveal>
        </View>
      )}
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
  // Beside the text and as tall as the row, its gap taken back.
  room: { marginStart: -space[4] },
  firstLine: { height: size.listOneLine - space[2] * 2 },
  secondLine: { height: size.listTwoLine - size.listOneLine },
  leading: {
    width: size.icon,
    height: size.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
