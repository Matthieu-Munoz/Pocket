"use client";

import {
  type Account,
  addMonths,
  capitalize,
  formatMoney,
  formatMonth,
  type Group,
  type Id,
  type Line,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { MoneyField } from "@/ui/system/money-field";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { Select } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import { DiscardDialog } from "./discard-dialog";
import { FormError, useDialogGuard, useInvalidSubmit } from "./form-feedback";
import {
  emptyInstalmentForm,
  INSTALMENT_FIELDS,
  type InstalmentErrors,
  type InstalmentField,
  type InstalmentForm,
  type InstalmentMode,
  instalmentFormPreview,
  setInstalmentCount,
  setInstalmentMode,
  setInstalmentPayment,
  validateInstalmentForm,
} from "./instalment-form";
import { monthOptions } from "./line-form";

export const INSTALMENT_TITLE = "Paiement en plusieurs fois";

const MODES = [
  { value: "count", label: "Nombre de mois" },
  { value: "payments", label: "Chaque paiement" },
] as const;

export type InstalmentDialogProps = {
  open: boolean;
  current: MonthKey;
  groups: readonly Group[];
  accounts: readonly Account[];
  defaultAccountId: Id | null;
  onClose: () => void;
  /** The line made: the screen refreshes and selects it. */
  onSaved: (line: Line) => void;
};

/**
 * _Paiement en plusieurs fois_ (plan.md § Instalment purchase): a dialog on
 * the web, _Nombre de mois_ or _Chaque paiement_, the pencil preview, then
 * `POST lines/instalment` (one bill line, automatic, with its overrides).
 */
export function InstalmentDialog(props: InstalmentDialogProps) {
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={INSTALMENT_TITLE}
      form
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
    >
      {props.open ? <InstalmentDialogForm {...props} /> : null}
    </Dialog>
  );
}

function InstalmentDialogForm({
  current,
  groups,
  accounts,
  defaultAccountId,
  onClose,
  onSaved,
}: InstalmentDialogProps) {
  const formId = useId();
  const fieldId = (f: InstalmentField) => `${formId}-${f}`;
  const formRef = useRef<HTMLFormElement>(null);
  // Once per dialog: a retry after a lost answer finds the same line.
  const [lineId] = useState<Id>(newId);
  const [initial] = useState(() =>
    emptyInstalmentForm({ current, groups, defaultAccountId }),
  );
  const [form, setForm] = useState<InstalmentForm>(initial);
  const [errors, setErrors] = useState<InstalmentErrors>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const invalid = useInvalidSubmit();

  const dirty = form !== initial;
  const close = () => (dirty ? setConfirmLeave(true) : onClose());
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave(true));

  const update = (next: InstalmentForm, cleared: InstalmentField[]) => {
    setForm(next);
    if (cleared.some((f) => errors[f])) {
      setErrors((e) => {
        const rest = { ...e };
        for (const f of cleared) delete rest[f];
        return rest;
      });
    }
  };

  const liveGroups = groups.filter((g) => g.archivedAt === null);
  const payingAccounts = accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );
  const preview = instalmentFormPreview(form);

  const save = async () => {
    if (saving) return;
    setFormError(null);
    const result = validateInstalmentForm(form, lineId);
    if (!result.ok) {
      setErrors(result.errors);
      invalid.report(
        INSTALMENT_FIELDS.filter((f) => result.errors[f]).map(fieldId),
      );
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const { line } = await api.linesInstalment({ body: result.body });
      onSaved(line);
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      ref={formRef}
      id={formId}
      noValidate
      className="flex flex-col gap-4 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      <TextField
        id={fieldId("name")}
        label="Nom"
        value={form.name}
        autoComplete="off"
        readOnly={saving}
        errorText={errors.name}
        onChange={(event) =>
          update({ ...form, name: event.target.value }, ["name"])
        }
      />
      {form.mode === "count" ? (
        <MoneyField
          id={fieldId("total")}
          label="Montant total"
          value={form.total}
          readOnly={saving}
          errorText={errors.total}
          onValueChange={(total, totalError) =>
            update({ ...form, total, totalError }, ["total", "count"])
          }
        />
      ) : null}
      <SegmentedButtons<InstalmentMode>
        label="Saisie des paiements"
        options={MODES}
        value={form.mode}
        onChange={(mode) =>
          update(setInstalmentMode(form, mode), ["total", "payments"])
        }
        className="self-start"
      />
      <TextField
        id={fieldId("count")}
        label="Nombre de mois"
        value={form.count}
        inputMode="numeric"
        autoComplete="off"
        short
        readOnly={saving}
        errorText={errors.count}
        onChange={(event) =>
          update(setInstalmentCount(form, event.target.value), [
            "count",
            "payments",
          ])
        }
      />
      {form.mode === "payments" && form.payments.length > 0 ? (
        <fieldset
          id={fieldId("payments")}
          tabIndex={-1}
          className="flex flex-col gap-3"
        >
          <legend className="mb-2 text-title-small text-on-surface-variant">
            Chaque paiement
          </legend>
          {form.payments.map((amount, i) => {
            const month = addMonths(form.firstMonth, i);
            return (
              <MoneyField
                // biome-ignore lint/suspicious/noArrayIndexKey: one field per month, in order
                key={i}
                label={capitalize(formatMonth(month, "long"))}
                value={amount}
                readOnly={saving}
                errorText={
                  amount === null && errors.payments ? errors.payments : null
                }
                onValueChange={(cents) =>
                  update(setInstalmentPayment(form, i, cents), [
                    "payments",
                    "total",
                  ])
                }
              />
            );
          })}
        </fieldset>
      ) : null}
      <Select
        label="Premier paiement"
        options={monthOptions(current, 12, 24)}
        value={form.firstMonth}
        readOnly={saving}
        onChange={(event) =>
          update({ ...form, firstMonth: event.target.value as MonthKey }, [])
        }
      />
      <TextField
        id={fieldId("dueDay")}
        label="Prélevé le"
        value={form.dueDay}
        inputMode="numeric"
        autoComplete="off"
        short
        readOnly={saving}
        supportingText="du mois"
        errorText={errors.dueDay}
        onChange={(event) =>
          update({ ...form, dueDay: event.target.value }, ["dueDay"])
        }
      />
      <Select
        id={fieldId("groupId")}
        label="Groupe"
        options={liveGroups.map((g) => ({ value: g.id, label: g.name }))}
        value={form.groupId}
        readOnly={saving}
        errorText={errors.groupId}
        onChange={(event) =>
          update({ ...form, groupId: event.target.value }, ["groupId"])
        }
      />
      {payingAccounts.length > 0 ? (
        <Select
          label="Compte"
          options={payingAccounts.map((a) => ({ value: a.id, label: a.name }))}
          value={form.accountId ?? payingAccounts[0]?.id ?? ""}
          readOnly={saving}
          onChange={(event) =>
            update({ ...form, accountId: event.target.value || null }, [])
          }
        />
      ) : null}
      {form.mode === "payments" && form.total !== null ? (
        <p className="text-body-medium text-on-surface-variant">
          Montant total{" "}
          <span className="num-pencil text-pencil">
            {formatMoney(form.total)}
          </span>
        </p>
      ) : null}
      <p
        aria-live="polite"
        className="min-h-5 text-body-medium num-pencil text-pencil"
      >
        {preview}
      </p>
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
          onClose();
        }}
      />
    </form>
  );
}
