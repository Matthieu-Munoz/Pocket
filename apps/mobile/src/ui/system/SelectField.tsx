import type { MonthKey } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { FormMonthSheet } from "../bars/MonthListSheet";
import { fieldValueStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { FieldFrame } from "./FieldFrame";
import { useKeyboardFocus } from "./FocusRing";
import { useFieldFocus } from "./field-focus";
import { haptic } from "./haptics";
import { Icon } from "./Icon";
import { Pressable } from "./Pressable";
import { SelectMenu } from "./SelectMenu";
import { selectMenuWidth } from "./select-field";
import { useReducedMotion } from "./useReducedMotion";

const TURN_SPRING = springFor(motion.expressive.spatialFast);
/** The reduced form: a cross-fade, which Remove animations keeps. */
const FADE_SPRING = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};

export type SelectOption<V extends string> = { value: V; label: string };

export type SelectFieldProps<V extends string> = {
  label: string;
  optional?: boolean;
  value: V | null;
  options: readonly SelectOption<V>[];
  /** A budget month list opens at its value, or here when the field is empty. */
  monthAnchor?: MonthKey;
  onChange: (value: V) => void;
  errorText?: string | null;
  supportingText?: string | null;
  disabled?: boolean;
  testID?: string;
};

export function SelectField<V extends string>({
  label,
  optional,
  value,
  options,
  monthAnchor,
  onChange,
  errorText,
  supportingText,
  disabled = false,
  testID,
}: SelectFieldProps<V>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { focused, focusProps } = useKeyboardFocus();
  const focusTarget = useFieldFocus();
  const chosen = options.find((o) => o.value === value) ?? null;
  const body = fieldValueStyle();
  // The menu is as wide as the field (selectMenuWidth).
  const [fieldWidth, setFieldWidth] = useState(0);
  const menuWidth = selectMenuWidth(fieldWidth);

  return (
    <>
      <Pressable
        {...focusProps}
        ref={focusTarget}
        onPress={() => {
          // A text field above keeps its focus through the tap (the screens'
          // keyboardShouldPersistTaps), and Android raises its keyboard again
          // when the menu closes: put it away first.
          Keyboard.dismiss();
          setOpen(true);
        }}
        disabled={disabled}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={chosen ? { text: chosen.label } : undefined}
        accessibilityHint={errorText ?? supportingText ?? undefined}
        accessibilityState={{ disabled, expanded: open }}
        testID={testID}
        onLayout={(e) => setFieldWidth(e.nativeEvent.layout.width)}
      >
        <FieldFrame
          label={label}
          optional={optional}
          errorText={errorText}
          supportingText={supportingText}
          focused={open || focused}
          error={Boolean(errorText)}
          disabled={disabled}
          trailing={
            <Chevron
              open={open}
              color={
                disabled
                  ? withOpacity(
                      theme.colors.onSurface,
                      motion.stateLayer.disabledContent,
                    )
                  : theme.colors.onSurfaceVariant
              }
            />
          }
        >
          {(c) => (
            <Text style={[body, { color: c.text }]}>{chosen?.label ?? ""}</Text>
          )}
        </FieldFrame>
        {!monthAnchor && (
          <>
            {/* The menu anchors to the field and opens under it. */}
            <SelectMenu
              open={open}
              value={value}
              options={options}
              menuWidth={menuWidth}
              onChange={onChange}
              onClose={() => setOpen(false)}
            />
          </>
        )}
      </Pressable>
      {monthAnchor && open ? (
        <FormMonthSheet
          title={label}
          anchor={monthAnchor}
          value={value}
          options={options}
          onClose={() => setOpen(false)}
          onChoose={(next) => {
            haptic("segmentTick");
            onChange(next);
          }}
        />
      ) : null}
    </>
  );
}

/** `expand_more`, turned 180° while open; cross-faded to `expand_less` under reduced motion. */
function Chevron({ open, color }: { open: boolean; color: string }) {
  const reducedMotion = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.value = withSpring(
      open ? 1 : 0,
      reducedMotion ? FADE_SPRING : TURN_SPRING,
    );
  }, [open, reducedMotion, turn]);
  const turning = useAnimatedStyle(() => ({
    transform: [{ rotate: `${reducedMotion ? 0 : turn.value * 180}deg` }],
    opacity: reducedMotion ? 1 - turn.value : 1,
  }));
  const fadingIn = useAnimatedStyle(() => ({
    opacity: reducedMotion ? turn.value : 0,
  }));
  return (
    <View style={styles.chevron}>
      <Animated.View style={turning}>
        <Icon name="expand_more" color={color} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, fadingIn]}>
        <Icon name="expand_less" color={color} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Beside a wrapping value, the chevron keeps its size.
  chevron: { flexShrink: 0 },
});
