// The date field (pocket-controls § Text field family): the field anatomy as
// a trigger, the date as dd/mm/yyyy (_07/12/2026_; TalkBack hears it in
// words) and `calendar_today` (_Choisir une date_);
// pressing it opens the native Compose date picker dialog (pickers stay
// native and themed), with nothing selectable after `max`.
import { DatePickerDialog } from "@expo/ui/jetpack-compose";
import type { IsoDate } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { COPY } from "../copy";
import { fieldValueStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  dateFieldSpoken,
  dateFieldText,
  isoFromPicker,
  pickerBound,
} from "./date-field";
import { FieldFrame } from "./FieldFrame";
import { useKeyboardFocus } from "./FocusRing";
import { Icon } from "./Icon";
import { PocketHost } from "./PocketHost";
import { Pressable } from "./Pressable";

export type DateFieldProps = {
  label: string;
  value: IsoDate;
  /** The last selectable day (no future-dated transactions: today). */
  max?: IsoDate;
  onChange: (value: IsoDate) => void;
  errorText?: string | null;
  supportingText?: string | null;
  disabled?: boolean;
  testID?: string;
};

export function DateField({
  label,
  value,
  max,
  onChange,
  errorText,
  supportingText,
  disabled = false,
  testID,
}: DateFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { focused, focusProps } = useKeyboardFocus();
  const text = dateFieldText(value);
  const body = fieldValueStyle();

  return (
    <>
      <Pressable
        {...focusProps}
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: dateFieldSpoken(value) }}
        accessibilityHint={errorText ?? supportingText ?? COPY.field.chooseDate}
        accessibilityState={{ disabled, expanded: open }}
        testID={testID}
      >
        <FieldFrame
          label={label}
          errorText={errorText}
          supportingText={supportingText}
          focused={open || focused}
          error={Boolean(errorText)}
          disabled={disabled}
          trailing={
            <Icon
              name="calendar_today"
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
          {(c) => <Text style={[body, { color: c.text }]}>{text}</Text>}
        </FieldFrame>
      </Pressable>
      {open ? (
        <PocketHost style={styles.dialogHost}>
          <DatePickerDialog
            initialDate={value}
            selectableDates={max ? { end: pickerBound(max) } : undefined}
            confirmButtonLabel={COPY.field.confirmDate}
            dismissButtonLabel={COPY.field.cancel}
            color={theme.colors.primary}
            onDateSelected={(date) => {
              setOpen(false);
              const iso = isoFromPicker(date);
              if (iso !== value) onChange(iso);
            }}
            onDismissRequest={() => setOpen(false)}
          />
        </PocketHost>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
