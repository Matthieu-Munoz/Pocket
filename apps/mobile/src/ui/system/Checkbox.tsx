// Pocket's checkbox (pocket-controls § Checkbox): an 18dp box with a 2dp
// border and 2dp corners; checked = Encre fill with a white check. The box
// fills and the check draws in with effects.default (06-motion § Touch
// reactions); reduced motion: the fill and the check cross-fade. In error the
// border (and the fill when checked) turns `error`. The whole row toggles,
// 56dp tall at least. A new label cross-fades; the supporting text opens
// under it and leaves (`Reveal`).
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  interpolateColor,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { FadeOnChange } from "./CrossFade";
import { Reveal } from "./Reveal";
import { RingPressable } from "./RingPressable";
import { checkLook, checkMark, checkMarkFrame } from "./selection-look";
import { useReducedMotion } from "./useReducedMotion";

const AnimatedPath = Animated.createAnimatedComponent(Path);

export type CheckboxProps = {
  label: string;
  /** What TalkBack reads, when it says more than the visible label. */
  accessibilityLabel?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** The row's value is refused: `error` border, and fill when checked. */
  error?: boolean;
  supportingText?: string;
  /**
   * Under the label, inside the toggle: what would sit beside it but goes on
   * its own line at large font sizes (setup step 6's amount).
   */
  detail?: ReactNode;
  /** A trailing action outside the toggle (an edit icon button). */
  trailing?: ReactNode;
  testID?: string;
};

const BOX = size.checkbox;
const CHECK = checkMark(BOX);
/** Reduced motion is handled here (a fade instead of the draw), so the spring always runs. */
const CHECK_SPRING = {
  ...springFor(motion.expressive.effectsDefault),
  reduceMotion: ReduceMotion.Never,
};

export function Checkbox({
  label,
  accessibilityLabel,
  checked,
  onChange,
  disabled = false,
  error = false,
  supportingText,
  detail,
  trailing,
  testID,
}: CheckboxProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const look = checkLook(checked, disabled, theme, error);
  const off = checkLook(false, disabled, theme, error);
  const on = checkLook(true, disabled, theme, error);
  const progress = useSharedValue(checked ? 1 : 0);
  useEffect(() => {
    progress.value = withSpring(checked ? 1 : 0, CHECK_SPRING);
  }, [checked, progress]);
  const mark = useAnimatedProps(() =>
    checkMarkFrame(CHECK.length, progress.value, reducedMotion),
  );
  const field = theme.pocket.field;
  const boxColors = useAnimatedStyle(() => ({
    borderColor: interpolateColor(progress.value, [0, 1], [off.mark, on.mark]),
    backgroundColor: interpolateColor(progress.value, [0, 1], [field, on.mark]),
  }));
  const text = disabled
    ? withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent)
    : theme.colors.onSurface;
  return (
    <View style={styles.row}>
      <RingPressable
        ring={{ radius: corner.small, inside: true }}
        onPress={() => onChange(!checked)}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={supportingText}
        accessibilityState={{ checked, disabled }}
        android_ripple={{
          color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
        }}
        testID={testID}
        style={styles.toggle}
      >
        <View style={styles.target}>
          <Animated.View style={[styles.box, boxColors]}>
            <Svg width={BOX} height={BOX} style={styles.mark}>
              <AnimatedPath
                d={CHECK.d}
                fill="none"
                stroke={look.onMark}
                strokeWidth={size.selectionOutline}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[CHECK.length, CHECK.length]}
                animatedProps={mark}
              />
            </Svg>
          </Animated.View>
        </View>
        <View style={styles.text}>
          <FadeOnChange value={label}>
            <Text style={[textStyle("bodyLarge"), { color: text }]}>
              {label}
            </Text>
          </FadeOnChange>
          {detail}
          <Reveal open={Boolean(supportingText)}>
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {supportingText}
            </Text>
          </Reveal>
        </View>
      </RingPressable>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  toggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listOneLine,
    paddingRight: space[2],
  },
  target: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: corner.extraSmall / 2,
    borderWidth: size.selectionOutline,
  },
  // Over the whole box, border included (absolute children start inside the
  // border), so the path's coordinates are the box's.
  mark: {
    position: "absolute",
    left: -size.selectionOutline,
    top: -size.selectionOutline,
  },
  text: { flex: 1, paddingVertical: space[2] },
});
