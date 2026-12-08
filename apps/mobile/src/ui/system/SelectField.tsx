// The select field (rebrand spec § Text fields): the field anatomy as a
// trigger, the chosen option's label and `expand_more`; pressing it opens
// Expo UI's native dropdown menu (menus stay native and themed), anchored
// under the field.
import {
  Box,
  Text as ComposeText,
  DropdownMenuGroup,
  DropdownMenuPopup,
  SelectableDropdownMenuItem,
} from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import { motion } from "@pocket/tokens";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { FieldFrame } from "./FieldFrame";
import { haptic } from "./haptics";
import { Icon } from "./Icon";
import { PocketHost } from "./PocketHost";

export type SelectOption<V extends string> = { value: V; label: string };

export type SelectFieldProps<V extends string> = {
  label: string;
  optional?: boolean;
  value: V | null;
  options: readonly SelectOption<V>[];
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
  onChange,
  errorText,
  supportingText,
  disabled = false,
  testID,
}: SelectFieldProps<V>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value) ?? null;
  const body = textStyle("bodyLarge");
  const item = textStyle("labelLarge");

  return (
    <Pressable
      onPress={() => setOpen(true)}
      disabled={disabled}
      accessibilityRole="combobox"
      accessibilityLabel={label}
      accessibilityValue={chosen ? { text: chosen.label } : undefined}
      accessibilityHint={errorText ?? supportingText ?? undefined}
      accessibilityState={{ disabled, expanded: open }}
      testID={testID}
    >
      <FieldFrame
        label={label}
        optional={optional}
        errorText={errorText}
        supportingText={supportingText}
        focused={open}
        error={Boolean(errorText)}
        disabled={disabled}
        trailing={
          <Icon
            name="expand_more"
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
          <Text numberOfLines={2} style={[body, { color: c.text }]}>
            {chosen?.label ?? ""}
          </Text>
        )}
      </FieldFrame>
      {/* The menu anchors to the field and opens under it. */}
      <PocketHost style={StyleSheet.absoluteFill} pointerEvents="none">
        <Box modifiers={[fillMaxSize()]}>
          <DropdownMenuPopup
            expanded={open}
            onDismissRequest={() => setOpen(false)}
          >
            <DropdownMenuGroup containerColor={theme.colors.surfaceContainer}>
              {options.map((option, index) => (
                <SelectableDropdownMenuItem
                  key={option.value}
                  selected={option.value === value}
                  shapes={{ index, count: options.length }}
                  onClick={() => {
                    setOpen(false);
                    haptic("segmentTick");
                    if (option.value !== value) onChange(option.value);
                  }}
                  colors={{
                    textColor: theme.colors.onSurface,
                    selectedTextColor: theme.colors.onPrimaryContainer,
                    selectedContainerColor: theme.colors.primaryContainer,
                  }}
                >
                  <SelectableDropdownMenuItem.Text>
                    <ComposeText
                      style={{
                        fontFamily: item.fontFamily,
                        fontSize: item.fontSize,
                      }}
                    >
                      {option.label}
                    </ComposeText>
                  </SelectableDropdownMenuItem.Text>
                </SelectableDropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuPopup>
        </Box>
      </PocketHost>
    </Pressable>
  );
}
