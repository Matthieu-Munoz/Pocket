// One amount asked in a sheet, with Pocket's keys (cloture-point lock):
// Clôture's _Autre montant_ (_Montant payé, Électricité_, _[montant] de plus
// que prévu_, _Valider_) and Point's _Non, corriger_ (_Ta banque affiche_,
// _Dans Pocket : [montant]_, _Corriger le solde_). The sheet is Compose's
// (`FormSheet`, `controls.sheet.*`); it ends with its one primary button.
import type { Cents } from "@pocket/shared";
import { useRef, useState } from "react";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { writeErrorMessage } from "../plan/useOnline";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";

export function AmountSheet({
  title,
  label,
  start,
  hint,
  button,
  onDone,
  onClose,
}: {
  title: string;
  /** What TalkBack calls the amount. */
  label: string;
  /** Filled in at first; null: empty. */
  start: Cents | null;
  /** Under the amount, from what is typed. */
  hint: (cents: Cents | null) => string | null;
  button: string;
  /** Resolved: the sheet goes. Rejected: it stays, with the error. */
  onDone: (cents: Cents) => Promise<void> | void;
  onClose: () => void;
}) {
  const entry = useKeypadAmount(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const amount = entry.cents;
  const save = async (close: () => void) => {
    if (busy.current || amount === null || amount <= 0) return;
    busy.current = true;
    setSaving(true);
    try {
      await onDone(amount);
    } catch (e) {
      busy.current = false;
      setSaving(false);
      setError(writeErrorMessage(e));
      return;
    }
    close();
  };
  return (
    <FormSheet
      title={title}
      cross
      dirty={amount !== start && !saving}
      keypad={(bottomInset) => (
        <SheetKeypad onKey={entry.press} bottomInset={bottomInset} />
      )}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          object
          label={button}
          loading={saving}
          disabled={amount === null || amount <= 0}
          onPress={() => void save(close)}
        />
      )}
    >
      <FormError message={error} />
      <AmountEntry
        ink
        label={label}
        text={entry.text}
        supportingText={entry.helper ?? hint(amount)}
      />
    </FormSheet>
  );
}
