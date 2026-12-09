"use client";

import {
  type Cents,
  type DueItem,
  formatMoney,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthStartRule,
  NBSP,
  newId,
} from "@pocket/shared";
import { useId, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { FormError, useInvalidSubmit } from "@/ui/plan/form-feedback";
import { Button } from "@/ui/system/button";
import { DateField } from "@/ui/system/date-field";
import { Dialog } from "@/ui/system/dialog";
import { MoneyField } from "@/ui/system/money-field";
import { Select } from "@/ui/system/select";
import { countsForNote, validateDefaults } from "./home-view";

export type ValidateTarget = {
  item: DueItem;
  line: { id: Id; name: string; defaultAccountId: Id | null };
  /** _Valider Électricité_. */
  title: string;
};

export type ValidateBody = {
  amount: Cents;
  date: IsoDate;
  accountId: Id;
  /**
   * Made once per form: _Réessayer_ and a second submit send the same id, so
   * the server answers the transaction a lost answer already made.
   */
  transactionId: Id;
};

/**
 * _Valider_ (patterns § À valider): _Montant réel_ prefilled with the plan
 * and _Prévu : 68 €_ in pencil under it, the date (the due date once it has
 * come, today when early, never later), the account, and _Compte pour_ when
 * the date is in another month. On the web it is a dialog: the date and
 * account controls bring their own popovers.
 */
export function ValidateDialog({
  target,
  today,
  rules,
  accounts,
  defaultAccountId,
  onClose,
  onValidate,
}: {
  target: ValidateTarget | null;
  today: IsoDate;
  rules: MonthStartRule[];
  accounts: { id: Id; name: string }[];
  defaultAccountId: Id | null;
  onClose: () => void;
  onValidate: (body: ValidateBody) => Promise<void>;
}) {
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={target?.title ?? HOME_COPY.validate}
      form
    >
      {target ? (
        <ValidateForm
          key={`${target.item.lineId}-${target.item.month}`}
          target={target}
          today={today}
          rules={rules}
          accounts={accounts}
          defaultAccountId={defaultAccountId}
          onCancel={onClose}
          onValidate={onValidate}
        />
      ) : null}
    </Dialog>
  );
}

function ValidateForm({
  target,
  today,
  rules,
  accounts,
  defaultAccountId,
  onCancel,
  onValidate,
}: {
  target: ValidateTarget;
  today: IsoDate;
  rules: MonthStartRule[];
  accounts: { id: Id; name: string }[];
  defaultAccountId: Id | null;
  onCancel: () => void;
  onValidate: (body: ValidateBody) => Promise<void>;
}) {
  const uid = useId();
  const invalid = useInvalidSubmit();
  const start = validateDefaults(target.item, target.line, today, {
    defaultAccountId,
  });
  const [amount, setAmount] = useState<Cents | null>(start.amount);
  const [parseError, setParseError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [date, setDate] = useState<IsoDate>(start.date);
  const [accountId, setAccountId] = useState<Id | null>(
    start.accountId ?? accounts[0]?.id ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [transactionId] = useState<Id>(newId);
  const [formError, setFormError] = useState<string | null>(null);
  const note = countsForNote(date, target.item.month, rules);

  const save = async () => {
    if (saving) return;
    setFormError(null);
    if (amount === null || amount <= 0) {
      setAmountError(parseError ?? HOME_COPY.amountRequired);
      invalid.report([`${uid}-amount`]);
      return;
    }
    if (accountId === null) return;
    setSaving(true);
    try {
      await onValidate({ amount, date, accountId, transactionId });
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-2 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      <MoneyField
        id={`${uid}-amount`}
        label="Montant réel"
        value={amount}
        main
        autoFocus
        readOnly={saving}
        errorText={amountError}
        supportingText={
          <span className="num-pencil text-pencil">
            Prévu{NBSP}: {formatMoney(target.item.planned)}
          </span>
        }
        onValueChange={(cents, message) => {
          setAmount(cents);
          setParseError(message);
          if (cents !== null) setAmountError(null);
        }}
      />
      <DateField
        label="Date"
        value={date}
        max={today}
        readOnly={saving}
        onChange={setDate}
        supportingText={note ?? undefined}
      />
      <Select
        label="Compte"
        options={accounts.map((a) => ({ value: a.id, label: a.name }))}
        value={accountId ?? ""}
        onChange={(event) => {
          if (!saving) setAccountId(event.target.value as Id);
        }}
      />
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={onCancel}>
          {HOME_COPY.undo}
        </Button>
        <Button type="submit" writes loading={saving}>
          {HOME_COPY.validate}
        </Button>
      </div>
    </form>
  );
}
