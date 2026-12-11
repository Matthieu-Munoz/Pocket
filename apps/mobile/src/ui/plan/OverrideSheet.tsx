// _Changer pour un mois_ (plan.md § Month overrides): a sheet with the month
// (defaults to the month shown in Plan) and the amount, the usual amount in
// pencil as its hint. A weekly line asks for an extra for that month,
// positive or negative, on top of the weekly amount, and its label says so
// (_En plus ou en moins en janvier_, placeholder _+0_). From outside Plan
// (Activity filtered by a line) it is _Changer pour ce mois seulement_, with
// the month fixed (`fixed`).
import {
  type Cents,
  formatMoney,
  type Line,
  type MonthKey,
  OVERRIDE_EXTRA_PLACEHOLDER,
  overrideAmountLabel,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { useRef, useState } from "react";
import { AmountField } from "../system/AmountField";
import { SelectField } from "../system/SelectField";
import { PLAN_COPY as C } from "./copy";
import { FormError } from "./FormError";
import { FormSheet, SheetButton } from "./FormSheet";
import { overrideMonthOptions } from "./line-form";
import { writeErrorMessage } from "./useOnline";

export function OverrideSheet({
  line,
  month,
  current,
  fixed = false,
  onClose,
  onSave,
}: {
  line: Line;
  month: MonthKey;
  current: MonthKey;
  /** _Changer pour ce mois seulement_: the month shown, not a choice. */
  fixed?: boolean;
  onClose: () => void;
  onSave: (month: MonthKey, amount: Cents) => Promise<void>;
}) {
  const weekly = line.frequency === "weekly";
  const [m, setM] = useState<MonthKey>(month);
  const [amount, setAmount] = useState<Cents | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const dirty = m !== month || amount !== null;

  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setFormError(null);
    if (amount === null) {
      setError(parseError ?? SCHEMA_MESSAGES.amountMissing);
      return;
    }
    setSaving(true);
    try {
      await onSave(m, amount);
      close();
    } catch (e) {
      setFormError(writeErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={fixed ? C.thisMonthOnly : C.changeForMonth}
      dirty={dirty && !saving}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          label={C.save}
          loading={saving}
          onPress={() => void save(close)}
        />
      )}
    >
      <FormError
        message={formError}
        onRetry={() => void save(lastClose.current)}
      />
      <SelectField<MonthKey>
        label={C.month}
        value={m}
        options={overrideMonthOptions(current, month)}
        disabled={saving || fixed}
        onChange={setM}
      />
      <AmountField
        label={overrideAmountLabel(weekly, m, current)}
        value={amount}
        allowZero
        allowNegative={weekly}
        disabled={saving}
        // The usual amount in pencil; a weekly extra, signed, from +0.
        placeholder={weekly ? OVERRIDE_EXTRA_PLACEHOLDER : undefined}
        supportingText={weekly ? null : formatMoney(line.amount)}
        errorText={error}
        onChange={(cents, message) => {
          setAmount(cents);
          setParseError(message);
          if (cents !== null) setError(null);
        }}
      />
    </FormSheet>
  );
}
