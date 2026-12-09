// Pocket's radio group (pocket-controls § Radio button): 20dp rings with a
// 2dp border; the chosen one Encre with a 10dp dot that scales in on
// spring.spatial.fast (06-motion § Touch reactions). Reduced motion: the dot
// cross-fades at full size. TalkBack hears a radio group named by `legend`;
// a group without one (the line editor's amount scope, right under the field
// it qualifies) shows no heading.
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { checkLook } from "./selection-look";
import { useReducedMotion } from "./useReducedMotion";

const DOT_SPRING = springFor(motion.expressive.spatialFast);
/** Leaving, the dot shrinks without the bounce, which would flip it through 0. */
const DOT_OUT = springFor(motion.standard.spatialFast);
/** The reduced form's fade, run here even under Remove animations. */
const DOT_FADE = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};
const RING = 20;
const DOT = 10;

export type RadioOption<V extends string> = {
  value: V;
  label: string;
  description?: string;
  icon?: SymbolName;
  /** A leading mark after the ring (an avatar), decorative. */
  leading?: ReactNode;
  /** A trailing figure, right-aligned in pencil (_105 € disponibles_). */
  trailing?: string;
  /** The option's spoken label when the visible one isn't enough. */
  spoken?: string;
  disabled?: boolean;
};

export type RadioGroupProps<V extends string> = {
  legend: string;
  /** A line under the legend (`bodySmall`, `onSurfaceVariant`). */
  supportingText?: string;
  /**
   * The legend is spoken but not drawn, when the field just above already
   * names the choice (the line editor's scope under _Montant_).
   */
  legendHidden?: boolean;
  /** Every option disabled (a save running). */
  disabled?: boolean;
  options: readonly RadioOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
  errorText?: string | null;
  testID?: string;
};

export function RadioGroup<V extends string>({
  legend,
  supportingText,
  legendHidden = false,
  disabled = false,
  options,
  value,
  onChange,
  errorText,
  testID,
}: RadioGroupProps<V>) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={legend}
      testID={testID}
      style={styles.group}
    >
      {legendHidden ? null : (
        <Text
          importantForAccessibility="no"
          style={[textStyle("labelLarge"), { color: theme.colors.onSurface }]}
        >
          {legend}
        </Text>
      )}
      {supportingText ? (
        <Text
          importantForAccessibility="no"
          style={[
            textStyle("bodySmall"),
            { color: theme.colors.onSurfaceVariant },
          ]}
        >
          {supportingText}
        </Text>
      ) : null}
      {options.map((option) => (
        <Radio
          key={option.value}
          option={disabled ? { ...option, disabled: true } : option}
          selected={option.value === value}
          onSelect={() => {
            if (option.value === value) return;
            haptic("segmentTick");
            onChange(option.value);
          }}
        />
      ))}
      {errorText ? (
        <View accessibilityLiveRegion="polite" style={styles.error}>
          <Icon
            name="error"
            size={size.iconInline}
            color={theme.colors.error}
          />
          <Text style={[textStyle("bodySmall"), { color: theme.colors.error }]}>
            {errorText}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Radio<V extends string>({
  option,
  selected,
  onSelect,
}: {
  option: RadioOption<V>;
  selected: boolean;
  onSelect: () => void;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const disabled = option.disabled === true;
  const look = checkLook(selected, disabled, theme);
  const scale = useSharedValue(selected ? 1 : 0);
  const fade = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    const target = selected ? 1 : 0;
    if (reducedMotion) {
      scale.value = 1;
      fade.value = withSpring(target, DOT_FADE);
    } else {
      scale.value = withSpring(target, selected ? DOT_SPRING : DOT_OUT);
      fade.value = target;
    }
  }, [selected, reducedMotion, scale, fade]);
  const dot = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: reducedMotion ? fade.value : scale.value > 0 ? 1 : 0,
  }));
  const text = disabled
    ? withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent)
    : theme.colors.onSurface;
  return (
    <Pressable
      onPress={onSelect}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={option.spoken ?? option.label}
      accessibilityHint={option.description}
      accessibilityState={{ checked: selected, disabled }}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.row}
    >
      <View style={styles.target}>
        <View
          style={[
            styles.ring,
            { borderColor: look.mark, backgroundColor: theme.pocket.field },
          ]}
        >
          <Animated.View
            style={[styles.dot, { backgroundColor: look.mark }, dot]}
          />
        </View>
      </View>
      {option.icon ? (
        <Icon name={option.icon} color={theme.colors.onSurfaceVariant} />
      ) : null}
      {option.leading ?? null}
      <View style={styles.text}>
        <Text style={[textStyle("bodyLarge"), { color: text }]}>
          {option.label}
        </Text>
        {option.description ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {option.description}
          </Text>
        ) : null}
      </View>
      {option.trailing ? (
        <Text
          style={[
            amountTextStyle("small", "planned"),
            styles.trailing,
            { color: theme.pocket.pencil },
          ]}
        >
          {option.trailing}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[1], alignSelf: "stretch" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: size.touchTarget,
    paddingRight: space[2],
  },
  target: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    width: RING,
    height: RING,
    borderRadius: corner.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: DOT, height: DOT, borderRadius: corner.full },
  text: { flex: 1, paddingVertical: space[2] },
  // A long name and its figure share the row: the figure wraps, right-aligned.
  trailing: { flexShrink: 1, maxWidth: "45%", textAlign: "right" },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    paddingHorizontal: space[4],
  },
});
