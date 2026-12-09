// The month capsule (bars spec § Month capsule): a 40dp `pocket.object`
// pill with a 1dp `outlineVariant` border holding `chevron_left` (_Mois
// précédent_) and `chevron_right` (_Mois suivant_), each a 44 × 38dp target
// grown to 48dp by its hit slop, with a 1 × 20dp divider between. At either
// end of the range the chevron is disabled (38 %). Each step is a
// `SEGMENT_TICK`.
import { corner, motion, size } from "@pocket/tokens";
import { Pressable, StyleSheet, View } from "react-native";
import { PLAN_COPY } from "../plan/copy";
import { Icon } from "../system/Icon";
import { usePlainTooltip } from "../system/Tooltip";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

const SLOP = {
  top: (size.touchTarget - size.monthCapsuleButtonHeight) / 2,
  bottom: (size.touchTarget - size.monthCapsuleButtonHeight) / 2,
  left: (size.touchTarget - size.monthCapsuleButtonWidth) / 2,
  right: (size.touchTarget - size.monthCapsuleButtonWidth) / 2,
};
/** The divider between the targets: 1 × 20dp (the spec's numbers). */
const DIVIDER = { width: 1, height: 20 };

export function MonthCapsule({
  canPrevious,
  canNext,
  onStep,
}: {
  canPrevious: boolean;
  canNext: boolean;
  onStep: (step: -1 | 1) => void;
}) {
  const { colors, pocket } = useTheme();
  return (
    <View
      style={[
        styles.capsule,
        { backgroundColor: pocket.object, borderColor: colors.outlineVariant },
      ]}
    >
      <Chevron
        icon="chevron_left"
        label={PLAN_COPY.previousMonth}
        disabled={!canPrevious}
        onPress={() => onStep(-1)}
      />
      <View
        style={[styles.divider, { backgroundColor: colors.outlineVariant }]}
      />
      <Chevron
        icon="chevron_right"
        label={PLAN_COPY.nextMonth}
        disabled={!canNext}
        onPress={() => onStep(1)}
      />
    </View>
  );
}

function Chevron({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: "chevron_left" | "chevron_right";
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { show, tooltip } = usePlainTooltip(label);
  const tint = disabled
    ? withOpacity(colors.onSurface, motion.stateLayer.disabledContent)
    : colors.onSurface;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={show}
      disabled={disabled}
      hitSlop={SLOP}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        foreground: true,
      }}
      style={styles.target}
    >
      {tooltip}
      <Icon name={icon} color={tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  capsule: {
    height: size.monthCapsule,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: corner.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  target: {
    width: size.monthCapsuleButtonWidth,
    height: size.monthCapsuleButtonHeight,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: corner.full,
    overflow: "hidden",
  },
  divider: DIVIDER,
});
