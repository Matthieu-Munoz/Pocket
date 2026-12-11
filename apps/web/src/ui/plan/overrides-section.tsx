"use client";

import {
  type Cents,
  capitalize,
  type Line,
  type LineOverride,
  type MonthKey,
  monthWords,
  OVERRIDE_EXTRA_PLACEHOLDER,
  overrideAmountLabel,
  SCHEMA_MESSAGES,
  withDe,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { MoneyText } from "@/ui/pocket/money-text";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";
import { MoneyField } from "@/ui/system/money-field";
import { formatMoneyInput } from "@/ui/system/money-field-logic";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { DiscardDialog } from "./discard-dialog";
import { FormError, useDialogGuard, useInvalidSubmit } from "./form-feedback";
import { overrideMonthOptions } from "./line-form";

/**
 * _Montants différents_ (plan.md § Month overrides): every override of the
 * line, oldest first, each removable with undo; one in a closed month is
 * read-only and says _Clôturé_. _Changer pour un mois_ opens the sheet
 * (month, amount; a weekly line asks for an extra, any sign).
 */
export function OverridesSection({
  line,
  overrides,
  month,
  current,
  closedMonths = [],
}: {
  line: Line;
  overrides: LineOverride[];
  month: MonthKey;
  current: MonthKey;
  /** Closed months: their overrides can't change. */
  closedMonths?: readonly MonthKey[];
}) {
  const router = useRouter();
  const snackbar = useSnackbar();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const online = useOnline();
  const refresh = () => startTransition(() => router.refresh());
  const mine = overrides
    .filter((o) => o.lineId === line.id)
    .sort((a, b) => (a.month < b.month ? -1 : 1));

  const put = async (m: MonthKey, amount: Cents) => {
    await api.lineOverridesPut({
      params: { id: line.id, month: m },
      body: { amount },
    });
  };

  const remove = async (o: LineOverride) => {
    try {
      await api.lineOverridesDelete({
        params: { id: line.id, month: o.month },
      });
      refresh();
      snackbar.show(`Montant ${withDe(monthWords(o.month, current))} retiré`, {
        label: "Annuler",
        onAction: () => {
          void put(o.month, o.amount).then(refresh, (error) => {
            snackbar.show(apiErrorMessage(error));
          });
        },
      });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    }
  };

  return (
    <section className="mt-4 flex flex-col gap-1">
      <h3 className="text-title-medium text-on-surface">Montants différents</h3>
      {mine.length > 0 ? (
        <ul className="flex flex-col">
          {mine.map((o) => (
            <li
              key={o.month}
              className="flex min-h-12 items-center gap-2 text-body-large text-on-surface"
            >
              <span className="flex-1">
                {capitalize(monthWords(o.month, current))}
              </span>
              <MoneyText
                cents={o.amount}
                style="pencil"
                sign={line.frequency === "weekly" ? "ledger" : "negativeOnly"}
              />
              {closedMonths.includes(o.month) ? (
                <span className="flex min-h-12 min-w-12 items-center justify-end pe-1 text-label-medium text-on-surface-variant">
                  Clôturé
                </span>
              ) : (
                <IconButton
                  icon="delete"
                  label="Supprimer"
                  // A write: off while offline, like _Changer pour un mois_.
                  disabled={!online}
                  onClick={() => void remove(o)}
                />
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <Button
        variant="text"
        icon="edit_calendar"
        className="self-start"
        writes
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Changer pour un mois
      </Button>
      <OverrideDialog
        open={open}
        line={line}
        month={month < current ? current : month}
        current={current}
        onClose={() => setOpen(false)}
        onSave={async (m, amount) => {
          await put(m, amount);
          setOpen(false);
          refresh();
        }}
      />
    </section>
  );
}

/**
 * The month override sheet (plan.md § Month overrides): _Changer pour un
 * mois_ in Plan, the month a choice; from anywhere else (Activity filtered by
 * a line) _Changer pour ce mois seulement_, the month fixed (`fixed`).
 */
export function OverrideDialog({
  open,
  line,
  month,
  current,
  fixed = false,
  onClose,
  onSave,
}: {
  open: boolean;
  line: Line;
  month: MonthKey;
  current: MonthKey;
  /** _Changer pour ce mois seulement_: the month shown, not a choice. */
  fixed?: boolean;
  onClose: () => void;
  onSave: (month: MonthKey, amount: Cents) => Promise<void>;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={fixed ? "Changer pour ce mois seulement" : "Changer pour un mois"}
      form
    >
      {open ? (
        <OverrideForm
          line={line}
          month={month}
          current={current}
          fixed={fixed}
          onCancel={onClose}
          onSave={onSave}
        />
      ) : null}
    </Dialog>
  );
}

function OverrideForm({
  line,
  month,
  current,
  fixed,
  onCancel,
  onSave,
}: {
  line: Line;
  month: MonthKey;
  current: MonthKey;
  fixed: boolean;
  onCancel: () => void;
  onSave: (month: MonthKey, amount: Cents) => Promise<void>;
}) {
  const weekly = line.frequency === "weekly";
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const [m, setM] = useState<MonthKey>(month);
  const [amount, setAmount] = useState<Cents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const options = overrideMonthOptions(current, month);
  const dirty = m !== month || amount !== null;
  const close = () => (dirty ? setConfirmLeave(true) : onCancel());
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave(true));

  const save = async () => {
    if (saving) return;
    setFormError(null);
    if (amount === null) {
      setError(parseError ?? SCHEMA_MESSAGES.amountMissing);
      invalid.report([`${uid}-amount`]);
      return;
    }
    setSaving(true);
    try {
      await onSave(m, amount);
    } catch (e) {
      // A server failure goes at the top of the form (R13), the field keeps its value.
      setFormError(apiErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      className="flex flex-col gap-2 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      <Select
        label="Mois"
        options={options}
        value={m}
        disabled={fixed}
        onChange={(event) => {
          if (!saving && !fixed) setM(event.target.value as MonthKey);
        }}
      />
      <MoneyField
        id={`${uid}-amount`}
        readOnly={saving}
        label={overrideAmountLabel(weekly, m, current)}
        value={amount}
        allowZero
        allowNegative={weekly}
        hint={
          weekly ? OVERRIDE_EXTRA_PLACEHOLDER : formatMoneyInput(line.amount)
        }
        errorText={error}
        onValueChange={(cents, message) => {
          setAmount(cents);
          setParseError(message);
          if (cents !== null) setError(null);
        }}
      />
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={close}>
          Annuler
        </Button>
        <Button type="submit" writes loading={saving}>
          Enregistrer
        </Button>
      </div>
      <DiscardDialog
        open={confirmLeave}
        onContinue={() => setConfirmLeave(false)}
        onDiscard={() => {
          setConfirmLeave(false);
          onCancel();
        }}
      />
    </form>
  );
}
