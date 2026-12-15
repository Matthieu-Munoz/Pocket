// The weekly sheet's _Heure_ (pocket-controls § Text field family): the
// field anatomy as a trigger, the time (_19:00_) and `schedule`; pressing it
// opens the time picker. Built like the date field from the family's
// FieldFrame (ui/system has no time field yet).
import { motion } from "@pocket/tokens";
import { useState } from "react";
import { Text } from "react-native";
import { textStyle } from "@/ui/fonts";
import { FieldFrame } from "@/ui/system/FieldFrame";
import { useKeyboardFocus } from "@/ui/system/FocusRing";
import { Icon } from "@/ui/system/Icon";
import { Pressable } from "@/ui/system/Pressable";
import { useTheme } from "@/ui/theme";
import { withOpacity } from "@/ui/theme-map";
import { TimeDialog } from "./TimeDialog";

export function TimeField({
  label,
  value,
  hint,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  /** Spoken after the value (_Heure du rappel_). */
  hint?: string;
  onChange: (time: string) => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { focused, focusProps } = useKeyboardFocus();
  return (
    <>
      <Pressable
        {...focusProps}
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityHint={hint}
        accessibilityState={{ disabled, expanded: open }}
      >
        <FieldFrame
          label={label}
          focused={open || focused}
          error={false}
          disabled={disabled}
          trailing={
            <Icon
              name="schedule"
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
            <Text style={[textStyle("bodyLarge"), { color: c.text }]}>
              {value}
            </Text>
          )}
        </FieldFrame>
      </Pressable>
      {open ? (
        <TimeDialog
          value={value}
          onChange={(time) => {
            setOpen(false);
            if (time !== value) onChange(time);
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
