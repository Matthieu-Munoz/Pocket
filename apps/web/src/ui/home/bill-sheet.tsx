"use client";

import {
  againstPlan,
  type Cents,
  type DueFailure,
  type DueItem,
  dueConfirmationError,
  dueWriteError,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthStartRule,
  newId,
  OBJECTS_COPY,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { useSheetDraft } from "@/ui/objects/sheet";
import { SheetError } from "@/ui/objects/sheet-error";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { SheetActions } from "@/ui/objects/sheet-rows";
import { Spoken } from "@/ui/objects/spoken";
import { useDayCheck } from "@/ui/objects/use-day-check";
import {
  countsForNote,
  type HomePot,
  validateDefaults,
  validatePotLine,
} from "@/ui/pocket/budget-rows";
import { Button } from "@/ui/system/button";
import { DateField } from "@/ui/system/date-field";
import { Chevron, Disclosure } from "@/ui/system/disclosure";
import { Reveal } from "@/ui/system/reveal";
import { Select } from "@/ui/system/select";
import type { RealAmount } from "./use-home-writes";

/**
 * The inside of _Montant de la facture_: the planned amount filled in, what
 * the one typed changes, and _Valider_. The date (its day, today when early),
 * the account and the month it counts for wait behind one row: they are right
 * most of the time, and without them a late bill couldn't be dated.
 */
export function BillSheet({
  item,
  current,
  line,
  pot,
  destinationError,
  today,
  rules,
  accounts,
  defaultAccountId,
  onSave,
}: {
  item: DueItem;
  current: DueItem | undefined;
  line: { defaultAccountId: Id | null };
  /** A bill its pot pays: what it covers is said. */
  pot: HomePot | null;
  destinationError: string | null;
  today: IsoDate;
  rules: MonthStartRule[];
  accounts: readonly { id: Id; name: string }[];
  defaultAccountId: Id | null;
  /** Resolves once saved: the sheet is the screen's to close. */
  onSave: (real: RealAmount) => Promise<void>;
}) {
  const uid = useId();
  const start = validateDefaults(
    item,
    line,
    today,
    { defaultAccountId },
    accounts,
  );
  const first = rawFromCents(start.amount);
  const { raw, entry, onKey } = useSheetAmount(first);
  const [date, setDate] = useState<IsoDate>(start.date);
  const [selected, setAccountId] = useState<Id | null>(start.accountId);
  const accountId = accounts.find((a) => a.id === selected)?.id ?? null;
  const day = useDayCheck();
  const [missing, setMissing] = useState(false);
  const [transactionId] = useState<Id>(newId);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<DueFailure | null>(null);
  // Read live: two presses in one task both see `saving` false.
  const busy = useRef(false);
  useSheetDraft(
    raw !== first ||
      entry.refused !== null ||
      day.refused ||
      date !== start.date ||
      selected !== start.accountId,
  );
  const amount = rawCents(raw);
  const blocked =
    dueConfirmationError(current, transactionId) ?? destinationError;
  const ready = !blocked && amount !== null && amount > 0;
  const error = blocked ?? dueWriteError(failure, current);
  const fromPot = validatePotLine(amount, pot);
  const gap = againstPlan(amount as Cents | null, item.planned);
  const counts = countsForNote(date, item.month, rules);

  const save = async () => {
    if (busy.current || !ready || !day.accepted()) return;
    if (accountId === null) {
      setMissing(true);
      return;
    }
    busy.current = true;
    setSaving(true);
    setFailure(null);
    try {
      await onSave({ amount, date, accountId, transactionId });
    } catch (cause) {
      // Saved, it stays busy: a press while the sheet leaves does nothing.
      busy.current = false;
      setFailure({ message: apiErrorMessage(cause), current });
    }
    setSaving(false);
  };

  return (
    <form
      noValidate
      className="text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <AmountEntry
        ink
        {...entry}
        readOnly={saving}
        error={!blocked && error ? `${uid}-error` : undefined}
      />
      <p
        aria-live="polite"
        className="min-h-5 text-center text-body-medium text-pencil"
      >
        {gap ? <Spoken name={gap.spoken}>{gap.text}</Spoken> : null}
      </p>
      {fromPot ? (
        <p
          aria-live="polite"
          className="mt-2 text-center text-body-medium text-pencil"
        >
          {fromPot.text}
        </p>
      ) : null}
      <Reveal show={Boolean(error)}>
        <div id={`${uid}-error`} className="mt-2">
          <SheetError message={error ?? ""} />
        </div>
      </Reveal>
      <Disclosure
        ref={day.row}
        open={accountId === null ? true : undefined}
        className="mt-3 border-y border-outline-variant"
        summaryClassName="text-body-large"
        summary={
          <>
            <Chevron className="text-pencil" />
            {OBJECTS_COPY.dateAndAccount}
          </>
        }
      >
        <div className="flex flex-col gap-2 pt-1 pb-3">
          <DateField
            label={HOME_COPY.date}
            value={date}
            max={today}
            readOnly={saving}
            onChange={setDate}
            onInvalidChange={day.onInvalidChange}
            supportingText={counts ?? undefined}
          />
          <Select
            label={HOME_COPY.account}
            options={[
              ...(accountId === null
                ? [{ value: "", label: HOME_COPY.choosePayer, disabled: true }]
                : []),
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
            errorText={
              missing && accountId === null
                ? accounts.length
                  ? HOME_COPY.choosePayer
                  : HOME_COPY.noPayer
                : undefined
            }
            value={accountId ?? ""}
            onChange={(event) => {
              if (!saving) setAccountId(event.target.value as Id);
            }}
          />
        </div>
      </Disclosure>
      <SheetActions>
        <Button
          type="submit"
          size="object"
          disabled={!ready}
          loading={saving}
          aria-describedby={blocked ? `${uid}-error` : undefined}
        >
          {HOME_COPY.validate}
        </Button>
      </SheetActions>
      <SheetKeypad
        onKey={(key) => {
          if (!saving) onKey(key);
        }}
      />
    </form>
  );
}
