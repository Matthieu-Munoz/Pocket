import type { MonthKey } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { useState } from "react";
import { Keyboard, Text } from "react-native";
import { FormMonthSheet } from "../bars/MonthListSheet";
import { fieldValueStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { Chevron } from "./Chevron";
import { FadeOnChange } from "./CrossFade";
import { FieldFrame } from "./FieldFrame";
import { useKeyboardFocus } from "./FocusRing";
import { useFieldFocus } from "./field-focus";
import { Pressable } from "./Pressable";
import { SelectMenu } from "./SelectMenu";
import { selectMenuWidth } from "./select-field";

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
            <FadeOnChange value={chosen?.label ?? ""}>
              <Text style={[body, { color: c.text }]}>
                {chosen?.label ?? ""}
              </Text>
            </FadeOnChange>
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
          onChoose={onChange}
        />
      ) : null}
    </>
  );
}
