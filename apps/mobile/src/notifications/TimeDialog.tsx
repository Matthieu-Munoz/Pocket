// A reminder's time picker (system-components § Date and time pickers):
// Compose's `TimePickerDialog`, 24-hour, themed, with the field family's
// _OK_ / _Annuler_. Expo UI's dialog has no title slot, so _Heure du
// rappel_ is the trigger's spoken hint rather than the dialog's title.
import { TimePickerDialog } from "@expo/ui/jetpack-compose";
import { StyleSheet } from "react-native";
import { COPY } from "@/ui/copy";
import { PocketHost } from "@/ui/system/PocketHost";
import { useTheme } from "@/ui/theme";
import { pickerInitial, timeFromPicker } from "./time";

export function TimeDialog({
  value,
  onChange,
  onDismiss,
}: {
  value: string;
  /** Called with the picked time (_07:05_), after which the dialog is closed. */
  onChange: (time: string) => void;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  return (
    <PocketHost style={styles.dialogHost}>
      <TimePickerDialog
        initialDate={pickerInitial(value)}
        is24Hour
        showVariantToggle
        confirmButtonLabel={COPY.field.confirmDate}
        dismissButtonLabel={COPY.field.cancel}
        color={theme.colors.primary}
        onDateSelected={(date) => onChange(timeFromPicker(date))}
        onDismissRequest={onDismiss}
      />
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
