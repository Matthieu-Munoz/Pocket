// One amount asked in a sheet, with Pocket's keys (cloture-point lock):
// Clôture's _Autre montant_ (_Montant payé, Électricité_, _[montant] de plus
// que prévu_, _Valider_) and Point's _Non, corriger_ (_Ta banque affiche_,
// _Dans Pocket : [montant]_, _Corriger le solde_). The caller says which
// amounts are right: a payment is above 0; a bank balance is any amount, 0 €
// included, below zero with Comptes' _Changer de signe_ key (D15: the
// figure and TalkBack show the sign). The sheet is Compose's
// (`FormSheet`, `controls.sheet.*`); it ends with its one primary button.
import type { Cents } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { textStyle } from "../fonts";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { writeErrorMessage } from "../plan/useOnline";
import { MoneyInText } from "../pocket/MoneyInText";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { Reveal } from "../system/Reveal";
import { useTheme } from "../theme";

export function AmountSheet({
  note,
  title,
  label,
  start,
  hint,
  button,
  sign = "positive",
  onDone,
  onClose,
}: {
  /**
   * Above the amount, shown and spoken: Point's _Dans Pocket : [montant]_
   * (`spoken` from the cents).
   */
  note?: { text: string; spoken: string };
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
   * zero (_Changer de signe_).
   */
  sign?: "positive" | "any";
  /** Resolved: the sheet goes. Rejected: it stays, with the error. */
  onDone: (cents: Cents) => Promise<void> | void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const any = sign === "any";
  const entry = useKeypadAmount(start === null ? null : Math.abs(start));
  const [negative, setNegative] = useState(any && start !== null && start < 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const amount =
    entry.cents === null
      ? null
      : negative && entry.cents !== 0
        ? -entry.cents
        : entry.cents;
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
      <Reveal open={error !== null} gap={space[3]}>
        <FormError message={error} />
      </Reveal>
      {note ? (
        <MoneyInText
          accessibilityLabel={note.spoken}
          style={[
            textStyle("bodyMedium"),
            styles.note,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {note.text}
        </MoneyInText>
      ) : null}
      <AmountEntry
        ink
        label={label}
        text={entry.text}
        supportingText={entry.helper ?? hint(amount)}
        negative={negative}
        onSign={any ? () => setNegative((was) => !was) : undefined}
      />
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  note: { textAlign: "center" },
});
