// One amount asked in a sheet, with Pocket's keys (cloture-point lock):
// Clôture's _Autre montant_ (_Montant payé, Électricité_, _[montant] de plus
// que prévu_, _Valider_) and Point's _Non, corriger_ (_Ta banque affiche_,
// _Dans Pocket : [montant]_, _Corriger le solde_). The caller says which
// amounts are right: a payment is above 0; a bank balance is any amount, 0 €
// included, below zero with the _Solde négatif_ switch (the keys have no
// minus: 09-content's balance correction switch). The sheet is Compose's
// (`FormSheet`, `controls.sheet.*`); it ends with its one primary button.
import type { Cents } from "@pocket/shared";
import { useRef, useState } from "react";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { writeErrorMessage } from "../plan/useOnline";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { Switch } from "../system/Switch";
import { CLOSE_ANDROID_COPY as A } from "./copy";

export function AmountSheet({
  title,
  label,
  start,
  hint,
  button,
  sign = "positive",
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
  /**
   * `positive`: above 0 only (a payment). `any`: a balance, 0 € or below
   * zero (_Solde négatif_).
   */
  sign?: "positive" | "any";
  /** Resolved: the sheet goes. Rejected: it stays, with the error. */
  onDone: (cents: Cents) => Promise<void> | void;
  onClose: () => void;
}) {
  const any = sign === "any";
  const entry = useKeypadAmount(start === null ? null : Math.abs(start));
  const [negative, setNegative] = useState(any && start !== null && start < 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const amount =
    entry.cents === null ? null : negative ? -entry.cents : entry.cents;
  const refused = amount === null || (!any && amount <= 0);
  const save = async (close: () => void) => {
    if (busy.current || refused) return;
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
          disabled={refused}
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
      {any ? (
        <Switch
          label={A.negativeBalance}
          checked={negative}
          onChange={setNegative}
          testID="amount-negative"
        />
      ) : null}
    </FormSheet>
  );
}
