// Pocket's radio group (rebrand spec § Selection controls): 20dp rings with
// a 2dp border; the chosen one Encre with a 10dp dot that scales in on the
// fast spatial spring. TalkBack hears a radio group named by `legend`.
import { corner, motion, size, space } from "@pocket/tokens";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { checkLook } from "./selection-look";
import { useReducedMotion } from "./useReducedMotion";

const DOT_SPRING = springFor(motion.standard.spatialFast);
const RING = 20;
const DOT = 10;

export type RadioOption<V extends string> = {
  value: V;
  label: string;
  description?: string;
  icon?: SymbolName;
  disabled?: boolean;
};

export type RadioGroupProps<V extends string> = {
  legend: string;
  options: readonly RadioOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
  errorText?: string | null;
  testID?: string;
};

export function RadioGroup<V extends string>({
  legend,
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
      <Text
        importantForAccessibility="no"
        style={[textStyle("labelLarge"), { color: theme.colors.onSurface }]}
      >
        {legend}
      </Text>
      {options.map((option) => (
        <Radio
          key={option.value}
          option={option}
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
  useEffect(() => {
    const target = selected ? 1 : 0;
    scale.value = reducedMotion ? target : withSpring(target, DOT_SPRING);
  }, [selected, reducedMotion, scale]);
  const dot = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value > 0 ? 1 : 0,
  }));
  const text = disabled
    ? withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent)
    : theme.colors.onSurface;
  return (
    <Pressable
      onPress={onSelect}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={option.label}
      accessibilityHint={option.description}
      accessibilityState={{ checked: selected, disabled }}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.row}
    >
      <View style={styles.target}>
        <View style={[styles.ring, { borderColor: look.mark }]}>
          <Animated.View
            style={[styles.dot, { backgroundColor: look.mark }, dot]}
          />
        </View>
      </View>
      {option.icon ? (
        <Icon name={option.icon} color={theme.colors.onSurfaceVariant} />
      ) : null}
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
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    paddingHorizontal: space[4],
  },
});
