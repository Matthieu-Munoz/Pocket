// The start-day sheet and its confirmation (settings.md § Start day;
// 09-content § Settings, § Confirmations; patterns § Computed results): _Le
// 1er du mois_, _Le 5_, _Un autre jour_ with a day select, the live sentence
// naming the transition month in the kit's result strip (ink: it names dates,
// not money), pinned above the one full-width _Enregistrer_ (D31, no
// _Annuler_). Saving a new day asks once: _Changer le début du
// mois ?_ with the transition in its body, _Changer_ and _Annuler_ (Compose's
// AlertDialog, its own text buttons). The sheet hides while it asks, and
// _Annuler_ brings it back as it was.
import { space } from "@pocket/tokens";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
import { ResultStrip } from "../pocket/ResultStrip";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { RadioGroup } from "../system/RadioGroup";
import { Reveal } from "../system/Reveal";
import { SelectField } from "../system/SelectField";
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
      {/* The sheet's gap between its fields opens with it. */}
      <Reveal open={form.choice === "other"} gap={space[4]}>
        <SelectField
          label={C.otherDay}
          value={String(form.other)}
          options={DAY_OPTIONS}
          onChange={(v) => onChange({ ...form, other: Number(v) })}
        />
      </Reveal>
    </>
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
          <ResultStrip sentence={sentence} kind="real" />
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
  return (
    <ConfirmDialog
      title={C.startDayTitle}
      body={body}
      confirm={C.change}
      cancel={C.cancel}
      onConfirm={onChange}
      onClose={onCancel}
    />
  );
}
