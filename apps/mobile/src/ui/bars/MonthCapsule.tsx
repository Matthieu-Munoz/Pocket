// The month arrows (round 2 § Item 8, option A, two keys): `chevron_left`
// (_Mois précédent_) and `chevron_right` (_Mois suivant_) are two separate
// keys `space.1half` apart, each 44 × 38dp, `corner.medium`, on
// `pocket.field`, sitting on the keypad's press base (`PressBase` variant
// `key`, `pocket.pressBaseKey` 3dp below): 41dp tall with the base, so
// pressing moves nothing around them. Pressed, a key travels down onto its
// base under a 10 % `onSurface` layer (at once under reduced motion). Each
// key's 48dp target is layout (`MONTH_KEY_TARGET`), not hitSlop. At either
// end of the range the key is disabled: flat, no base, `onSurface` 6 %, the
// chevron at 38 %. The step plays `SEGMENT_TICK` (the header's `step`), so
// the keys add no press-in haptic of their own. Once content scrolls under
// the header (`raised`), the bar turns surfaceContainer, which is
// `pocket.field` in dark, so the faces move one step up to
// `pocket.fieldRaised`.
import { corner, motion, size } from "@pocket/tokens";
import { StyleSheet, View } from "react-native";
import { PLAN_COPY } from "../plan/copy";
import { Icon } from "../system/Icon";
import { PressBase } from "../system/PressBase";
import { usePlainTooltip } from "../system/Tooltip";
import { MONTH_KEY, MONTH_KEY_TARGET } from "../system/target-layout";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

/**
 * A disabled key's container: `onSurface` at 6 % (round 2 § Item 8), half
 * the M3 disabled container (12 %); there is no 6 % token.
 */
const DISABLED_KEY_CONTAINER = motion.stateLayer.disabledContainer / 2;

export function MonthCapsule({
  canPrevious,
  canNext,
  onStep,
  raised = false,
}: {
  canPrevious: boolean;
  canNext: boolean;
  onStep: (step: -1 | 1) => void;
  /** Content is under the header: the bar is surfaceContainer. */
  raised?: boolean;
}) {
  return (
    <View style={styles.keys}>
      <MonthKey
        icon="chevron_left"
        label={PLAN_COPY.previousMonth}
        disabled={!canPrevious}
        raised={raised}
        onPress={() => onStep(-1)}
      />
      <MonthKey
        icon="chevron_right"
        label={PLAN_COPY.nextMonth}
        disabled={!canNext}
        raised={raised}
        onPress={() => onStep(1)}
      />
    </View>
  );
}

function MonthKey({
  icon,
  label,
  disabled,
  raised,
  onPress,
}: {
  icon: "chevron_left" | "chevron_right";
  label: string;
  disabled: boolean;
  raised: boolean;
  onPress: () => void;
}) {
  const { colors, pocket } = useTheme();
  const { show, tooltip } = usePlainTooltip(label);
  const tint = disabled
    ? withOpacity(colors.onSurface, motion.stateLayer.disabledContent)
    : colors.onSurface;
  return (
    <PressBase
      variant="key"
      disabled={disabled}
      haptic={null}
      radius={corner.medium}
      stateLayer={colors.onSurface}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={show}
      style={styles.target}
      objectStyle={[
        styles.face,
        {
          backgroundColor: disabled
            ? withOpacity(colors.onSurface, DISABLED_KEY_CONTAINER)
            : raised
              ? pocket.fieldRaised
              : pocket.field,
        },
      ]}
    >
      {tooltip}
      <Icon name={icon} color={tint} />
    </PressBase>
  );
}

const styles = StyleSheet.create({
  keys: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: MONTH_KEY.gap,
    flexShrink: 0,
  },
  target: {
    ...MONTH_KEY_TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
  face: {
    width: size.monthCapsuleButtonWidth,
    height: size.monthCapsuleButtonHeight,
    alignItems: "center",
    justifyContent: "center",
  },
});
