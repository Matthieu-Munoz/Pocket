// Pocket's checkbox (pocket-controls § Checkbox): an 18dp box with a 2dp
// border and 2dp corners; checked = Encre fill with a white check that draws
// in with effects.default (06-motion § Touch reactions). Reduced motion: the
// check cross-fades. The whole row toggles.
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { checkLook, checkMark, checkMarkFrame } from "./selection-look";
import { useReducedMotion } from "./useReducedMotion";

const AnimatedPath = Animated.createAnimatedComponent(Path);

export type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  supportingText?: string;
  /** A trailing action outside the toggle (an edit icon button). */
  trailing?: ReactNode;
  testID?: string;
};

const BOX = 18;
const CHECK = checkMark(BOX);
/** Reduced motion is handled here (a fade instead of the draw), so the spring always runs. */
const CHECK_SPRING = {
  ...springFor(motion.expressive.effectsDefault),
  reduceMotion: ReduceMotion.Never,
};

export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
  supportingText,
  trailing,
  testID,
}: CheckboxProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const look = checkLook(checked, disabled, theme);
  const progress = useSharedValue(checked ? 1 : 0);
  useEffect(() => {
    progress.value = withSpring(checked ? 1 : 0, CHECK_SPRING);
  }, [checked, progress]);
  const mark = useAnimatedProps(() =>
    checkMarkFrame(CHECK.length, progress.value, reducedMotion),
  );
  const text = disabled
    ? withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent)
    : theme.colors.onSurface;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onChange(!checked)}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityHint={supportingText}
        accessibilityState={{ checked, disabled }}
        android_ripple={{
          color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
        }}
        testID={testID}
        style={styles.toggle}
      >
        <View style={styles.target}>
          <View
            style={[
              styles.box,
              {
                borderColor: look.mark,
                backgroundColor: checked ? look.mark : theme.pocket.field,
              },
            ]}
          >
            <Svg width={BOX} height={BOX} style={styles.mark}>
              <AnimatedPath
                d={CHECK.d}
                fill="none"
                stroke={look.onMark}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[CHECK.length, CHECK.length]}
                animatedProps={mark}
              />
            </Svg>
          </View>
        </View>
        <View style={styles.text}>
          <Text style={[textStyle("bodyLarge"), { color: text }]}>{label}</Text>
          {supportingText ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {supportingText}
            </Text>
          ) : null}
        </View>
      </Pressable>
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
    minHeight: size.touchTarget,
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
    borderWidth: 2,
  },
  // Over the whole box, border included (absolute children start inside the
  // border), so the path's coordinates are the box's.
  mark: { position: "absolute", left: -2, top: -2 },
  text: { flex: 1, paddingVertical: space[2] },
});
