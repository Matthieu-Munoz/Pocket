// _Changer pour un mois_ (plan.md § Month overrides): a sheet with the month
// (defaults to the month shown in Plan; the open months, audit P16) and the
// amount, the usual amount in pencil as its placeholder (P17). A weekly line
// asks for an extra for that month, positive or negative, on top of the
// weekly amount, and its label says so (_En plus ou en moins en janvier_,
// placeholder _+0_). A result strip in pencil, pinned above _Enregistrer_,
// says what the month becomes (P15): _Loyer : 820 € en janvier au lieu de
// 780 €_, against what the month plans before the change, carry included
// (audit question 9), a weekly line's base read from the store's month rules. From
// outside Plan (Activity filtered by a line) it is _Changer pour ce mois
// seulement_, with the month fixed (`fixed`).
import {
  type Cents,
  type Line,
  type MonthKey,
  OVERRIDE_EXTRA_PLACEHOLDER,
  overrideAmountLabel,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { deviceToday } from "@/data/today";
import { ResultStrip } from "../pocket/ResultStrip";
import { AmountField } from "../system/AmountField";
import { amountInputText } from "../system/amount";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { SelectField } from "../system/SelectField";
import { PLAN_COPY as C } from "./copy";
import { overrideSheetMonths, overrideStripSentence } from "./override-sheet";
import { rulesOrDefault } from "./plan-data";
import { usePocketData } from "./pocket-store";
import { useLineMonthPlan } from "./use-month-plan";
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
  const today = deviceToday();
  const { data } = usePocketData(today);
  const calendar = {
    rules: rulesOrDefault(data?.rules ?? [], today),
    accounts: data?.accounts ?? [],
  };
  // Only the months the line plans; opened on one it doesn't (a yearly bill
  // from Plan's décembre), the sheet starts on the first it does.
  const months = overrideSheetMonths(
    today,
    calendar,
    data?.closes ?? [],
    month,
    line,
  );
  const [start] = useState<MonthKey>(() =>
    months.some((o) => o.value === month) ? month : (months[0]?.value ?? month),
  );
  const [m, setM] = useState<MonthKey>(start);
  const [amount, setAmount] = useState<Cents | null>(null);
  // _Au lieu de_: the month's plan before the change, carry included (Q9).
  const monthPlan = useLineMonthPlan(line.id, m);
  const [parseError, setParseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const dirty = m !== start || amount !== null;

  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setFormError(null);
    if (amount === null) {
      haptic("reject");
      setError(parseError ?? SCHEMA_MESSAGES.amountMissing);
      return;
    }
    setSaving(true);
    try {
      await onSave(m, amount);
      haptic("confirm");
      close();
    } catch (e) {
      haptic("reject");
      setFormError(writeErrorMessage(e));
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={fixed ? C.thisMonthOnly : C.changeForMonth}
      dirty={dirty}
      saving={saving}
      onClose={onClose}
      action={(close) => (
        <>
          <ResultStrip
            sentence={overrideStripSentence({
              line,
              month: m,
              amount,
              calendar,
              current,
              monthPlan,
            })}
            kind="planned"
          />
          <SheetButton
            label={C.save}
            loading={saving}
            onPress={() => void save(close)}
          />
        </>
      )}
    >
      {/* The sheet's own gap between its fields. */}
      <Reveal open={formError !== null} gap={space[4]}>
        <FormError
          message={formError}
          onRetry={() => void save(lastClose.current)}
        />
      </Reveal>
      <SelectField<MonthKey>
        monthAnchor={current}
        label={C.month}
        value={m}
        options={months}
        disabled={saving || fixed}
        onChange={setM}
      />
      <AmountField
        label={overrideAmountLabel(weekly, m, current)}
        value={amount}
        allowZero
        allowNegative={weekly}
        disabled={saving}
        // The usual amount in pencil (P17); a weekly extra, signed, from +0.
        placeholder={
          weekly ? OVERRIDE_EXTRA_PLACEHOLDER : amountInputText(line.amount)
        }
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
