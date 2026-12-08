// Pocket's chip (rebrand spec § Chips and segmented buttons): 32dp in a 48dp
// target, `corner.small`, white with a 1.5dp outlineVariant border; selected
// on primaryContainer with a check in place of the leading icon. No base.
// A removable chip ends with its own `close` button.
//
// The 48dp target is layout, not hitSlop: Android drops a touch outside a
// parent's box (and outside any `overflow: "hidden"` one) before it reads a
// child's hitSlop. So each pressable is 48dp tall and draws its part of the
// chip 8dp in; the pressed state layer replaces the ripple, which would fill
// the whole target (`target-layout.ts`).
import { corner, motion, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon } from "./Icon";
import { chipLook } from "./selection-look";
import {
  CHIP_CLOSE_PADDING,
  CHIP_CLOSE_TARGET,
  CHIP_CLOSE_WIDTH,
  CHIP_INSET,
  CHIP_MIN_WIDTH,
} from "./target-layout";

export type ChipProps = {
  label: string;
  /** A filter chip: selected or not. Omit for an action or input chip. */
  selected?: boolean;
  /** An icon or a 24dp avatar before the label (replaced by the check when selected). */
  leading?: ReactNode;
  onPress?: () => void;
  /** An input chip: its trailing `close` removes it. */
  onRemove?: () => void;
  /** The `close` button's content description (09-content § Controls). */
  removeLabel?: string;
  disabled?: boolean;
  testID?: string;
};

export function Chip({
  label,
  selected,
  leading,
  onPress,
  onRemove,
  removeLabel,
  disabled = false,
  testID,
}: ChipProps) {
  const theme = useTheme();
  const look = chipLook(selected === true, disabled, theme);
  const start = selected ? (
    <Icon name="check" size={size.iconInline} color={look.content} />
  ) : (
    leading
  );
  const removable = onRemove !== undefined;
  const border = look.border ?? undefined;
  const borderWidth = look.border ? size.fieldBorder : 0;
  const layer = withOpacity(look.content, motion.stateLayer.pressed);
  const pressedLayer = (pressed: boolean) =>
    pressed && !disabled ? (
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: layer }]}
      />
    ) : null;
  return (
    <View style={styles.chip}>
      <Pressable
        onPress={() => {
          if (selected !== undefined) haptic("segmentTick");
          onPress?.();
        }}
        disabled={disabled || !onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{
          disabled,
          ...(selected !== undefined ? { selected } : null),
        }}
        testID={testID}
        style={[styles.target, styles.mainTarget]}
      >
        {({ pressed }) => (
          <View
            style={[
              styles.face,
              {
                backgroundColor: look.fill ?? undefined,
                borderColor: border,
                borderWidth,
                paddingLeft: start ? space[2] : space[4],
                paddingRight: removable ? 0 : space[4],
              },
              removable ? styles.faceStart : null,
            ]}
          >
            {start}
            <Text style={[textStyle("labelLarge"), { color: look.content }]}>
              {label}
            </Text>
            {pressedLayer(pressed)}
          </View>
        )}
      </Pressable>
      {removable ? (
        <Pressable
          onPress={onRemove}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={removeLabel}
          style={[styles.target, styles.closeTarget]}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.face,
                styles.faceEnd,
                {
                  backgroundColor: look.fill ?? undefined,
                  borderColor: border,
                  borderWidth,
                },
              ]}
            >
              <Icon name="close" size={size.iconInline} color={look.content} />
              {pressedLayer(pressed)}
            </View>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // A row that doesn't clip: its two pressables stretch to the same height.
  chip: { flexDirection: "row", alignSelf: "flex-start" },
  target: { paddingVertical: CHIP_INSET },
  mainTarget: { minWidth: CHIP_MIN_WIDTH },
  // 48dp wide; the face keeps its own width and the rest is invisible target.
  closeTarget: { width: CHIP_CLOSE_TARGET, alignItems: "flex-start" },
  face: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: size.chip,
    borderRadius: corner.small,
    overflow: "hidden",
  },
  // The label's part of an input chip: square, open end towards the close.
  faceStart: {
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    borderRightWidth: 0,
  },
  faceEnd: {
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderLeftWidth: 0,
    flexGrow: 0,
    width: CHIP_CLOSE_WIDTH,
    paddingLeft: CHIP_CLOSE_PADDING.left,
    paddingRight: CHIP_CLOSE_PADDING.right,
  },
});
