// The start-day sheet and its confirmation (settings.md § Start day;
// 09-content § Settings, § Confirmations; patterns § Computed results): _Le
// 1er du mois_, _Le 5_, _Un autre jour_ with a day select, the live sentence
// naming the transition month pinned above the one full-width _Enregistrer_
// (D31, no _Annuler_). Saving a new day asks once: _Changer le début du
// mois ?_ with the transition in its body, _Changer_ and _Annuler_ (Compose's
// AlertDialog, its own text buttons). The sheet hides while it asks, and
// _Annuler_ brings it back as it was.
import {
  AlertDialog,
  Text as ComposeText,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { FormSheet, SheetButton } from "../plan/FormSheet";
import { PocketHost } from "../system/PocketHost";
import { RadioGroup } from "../system/RadioGroup";
import { SelectField } from "../system/SelectField";
import { useTheme } from "../theme";
import { SETTINGS_COPY as C } from "./copy";
import type { StartDayChoice } from "./settings-model";

const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: i === 0 ? C.firstOfMonth : `Le ${i + 1}`,
}));

export type StartDayForm = { choice: StartDayChoice; other: number };

/** The day a form picks. */
export function pickedDay(form: StartDayForm): number {
  return form.choice === "other" ? form.other : Number(form.choice);
}

/** The sheet's fields and its pinned result (no sheet: tests render it alone). */
export function StartDayFields({
  form,
  onChange,
}: {
  form: StartDayForm;
  onChange: (form: StartDayForm) => void;
}) {
  return (
    <>
      <RadioGroup<StartDayChoice>
        legend={C.startDay}
        legendHidden
        value={form.choice}
        onChange={(choice) => onChange({ ...form, choice })}
        options={[
          { value: "1", label: C.firstOfMonth },
          { value: "5", label: C.fifth },
          { value: "other", label: C.otherDay },
        ]}
      />
      {form.choice === "other" ? (
        <SelectField
          label={C.otherDay}
          value={String(form.other)}
          options={DAY_OPTIONS}
          onChange={(v) => onChange({ ...form, other: Number(v) })}
        />
      ) : null}
    </>
  );
}

/** The live sentence above _Enregistrer_ (Result strip, a sentence: `bodyMedium`). */
export function StartDayResult({ sentence }: { sentence: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={styles.result}>
      <Text
        testID="start-day-sentence"
        style={[textStyle("bodyMedium"), { color: colors.onSurface }]}
      >
        {sentence}
      </Text>
    </View>
  );
}

export function StartDaySheet({
  form,
  dirty,
  sentence,
  onChange,
  onSave,
  onClose,
}: {
  form: StartDayForm;
  /** The picked day differs from the stored one: leaving asks first. */
  dirty: boolean;
  sentence: string;
  onChange: (form: StartDayForm) => void;
  /** _Enregistrer_: the caller asks, or closes when nothing changes. */
  onSave: (close: () => void) => void;
  onClose: () => void;
}) {
  return (
    <FormSheet
      title={C.startDay}
      dirty={dirty}
      onClose={onClose}
      action={(close) => (
        <>
          <StartDayResult sentence={sentence} />
          <SheetButton label={C.save} onPress={() => onSave(close)} />
        </>
      )}
    >
      <StartDayFields form={form} onChange={onChange} />
    </FormSheet>
  );
}

/** _Changer le début du mois ?_ / the transition / _Changer_, _Annuler_. */
export function StartDayDialog({
  body,
  onChange,
  onCancel,
}: {
  body: string;
  onChange: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onCancel}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{C.startDayTitle}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <ComposeText>{body}</ComposeText>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton onClick={onChange}>
            <ComposeText>{C.change}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onCancel}>
            <ComposeText>{C.cancel}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  // Result strip: `space.3` above, `space.2` to the button (the action's gap).
  result: { paddingTop: space[1] },
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
