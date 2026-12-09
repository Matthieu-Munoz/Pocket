"use client";

import {
  type Cents,
  type DueItem,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthStartRule,
  newId,
} from "@pocket/shared";
import { useId, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { potOptionLabel } from "@/ui/add/draft";
import { FormError, useInvalidSubmit } from "@/ui/plan/form-feedback";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { DateField } from "@/ui/system/date-field";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { MoneyField } from "@/ui/system/money-field";
import { Select } from "@/ui/system/select";
import {
  countsForNote,
  type HomePot,
  validateDefaults,
  validatePotLine,
} from "./home-view";

export type ValidateTarget = {
  item: DueItem;
  line: { id: Id; name: string; defaultAccountId: Id | null };
  /** _Valider Électricité_. */
  title: string;
  /** A pot-paid bill: its pot, set and not changed here (it is the line's). */
  pot?: HomePot | null;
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
  const pot = target.pot ?? null;
  const potLine = validatePotLine(amount, pot);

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
        label={HOME_COPY.realAmount}
        value={amount}
        main
        autoFocus
        readOnly={saving}
        errorText={amountError}
        supportingText={
          <span className="num-pencil text-pencil">
            {HOME_COPY.planned(target.item.planned)}
          </span>
        }
        onValueChange={(cents, message) => {
          setAmount(cents);
          setParseError(message);
          if (cents !== null) setAmountError(null);
        }}
      />
      {pot ? (
        // patterns § Provision: _Payé avec la poche …_ already set, and what
        // it covers of the amount, or the shortfall (information, not an error).
        <div className="flex flex-col gap-1 pb-2">
          <p className="flex items-center gap-2 text-body-large text-on-surface">
            <Icon name="savings" className="shrink-0 text-on-surface-variant" />
            {potOptionLabel(pot.name)}
          </p>
          <p
            aria-live="polite"
            className={cx(
              "text-body-medium",
              potLine?.tone === "pencil"
                ? "num-pencil text-pencil"
                : "text-on-surface-variant",
            )}
          >
            {potLine?.text}
          </p>
        </div>
      ) : null}
      <DateField
        label={HOME_COPY.date}
        value={date}
        max={today}
        readOnly={saving}
        onChange={setDate}
        supportingText={note ?? undefined}
      />
      <Select
        label={HOME_COPY.account}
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
