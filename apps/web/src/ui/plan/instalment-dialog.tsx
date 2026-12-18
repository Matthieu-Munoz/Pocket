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
import { useEffect, useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLoadedState, useRun } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { MoneyInText } from "@/ui/pocket/money-text";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { MoneyField } from "@/ui/system/money-field";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { Select } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import styles from "./editor.module.css";
import {
  DAYS,
  EditorAmount,
  EditorHeader,
  EditorMore,
  type EditorPreviewProps,
  EditorTray,
  previewCreation,
} from "./editor-parts";
import {
  emptyInstalmentForm,
  INSTALMENT_FIELDS,
  type InstalmentErrors,
  type InstalmentField,
  type InstalmentForm,
  type InstalmentMode,
  type InstalmentPrefill,
  instalmentFormPreview,
  setInstalmentCount,
  setInstalmentMode,
  setInstalmentPayment,
  validateInstalmentForm,
} from "./instalment-form";
import { monthOptions } from "./line-form";
import { useOpenKey } from "./use-open-key";

export const INSTALMENT_TITLE = "Paiement en plusieurs fois";

const MODES = [
  { value: "count", label: "Nombre de mois" },
  { value: "payments", label: "Chaque paiement" },
] as const;

export type InstalmentDialogProps = EditorPreviewProps & {
  open: boolean;
  current: MonthKey;
  groups: readonly Group[];
  accounts: readonly Account[];
  defaultAccountId: Id | null;
  /** What _Tester un achat_ already knows of it. */
  prefill?: InstalmentPrefill;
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
  return <InstalmentDialogForm key={useOpenKey(props.open)} {...props} />;
}

/**
 * The dialog and its form: the preview is a Result strip pinned above the
 * buttons (plan.md § Instalment purchase, audit P12), the fields scrolling
 * under it.
 */
function InstalmentDialogForm({
  open,
  current,
  groups,
  accounts,
  defaultAccountId,
  prefill,
  onClose,
  onSaved,
  input,
  today,
  onPreview,
  onDirtyChange,
}: InstalmentDialogProps) {
  const formId = useId();
  const fieldId = (f: InstalmentField) => `${formId}-${f}`;
  const formRef = useRef<HTMLFormElement>(null);
  // Once per dialog: a retry after a lost answer finds the same line.
  const [lineId] = useState<Id>(newId);
  const [initial] = useState(() => {
    const base = emptyInstalmentForm({
      current: input?.month ?? current,
      groups,
      defaultAccountId,
      prefill,
    });
    return input && !prefill ? { ...base, count: "3", dueDay: "5" } : base;
  });
  const state = useLoadedState();
  const [more, setMore] = useState(false);
  const [form, setForm] = useState<InstalmentForm>(initial);
  const [errors, setErrors] = useState<InstalmentErrors>({});
  const [saving, setSaving] = useState(false);
  const run = useRun();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const invalid = useInvalidSubmit();

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useEffect(() => onDirtyChange?.(dirty), [onDirtyChange, dirty]);
  useLeaveGuard(Boolean(input) && dirty && !saving);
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
      const ids = INSTALMENT_FIELDS.filter(
        (f) => result.errors[f] && (form.mode === "count" || f !== "total"),
      );
      if (input && form.mode === "payments") setMore(true);
      invalid.report(ids.map(fieldId));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const { line } = await run({
        type: "instalment.create",
        body: result.body,
      });
      onSaved(line);
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const modePicker = (
    <SegmentedButtons<InstalmentMode>
      label="Saisie des paiements"
      options={MODES}
      value={form.mode}
      onChange={(mode) =>
        update(setInstalmentMode(form, mode), ["total", "payments"])
      }
      className="self-start"
    />
  );
  const paymentFields =
    form.mode === "payments" && form.payments.length > 0 ? (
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
    ) : null;
  const accountField =
    payingAccounts.length > 0 ? (
      <Select
        label="Compte"
        options={payingAccounts.map((a) => ({ value: a.id, label: a.name }))}
        value={form.accountId ?? payingAccounts[0]?.id ?? ""}
        readOnly={saving}
        onChange={(event) =>
          update({ ...form, accountId: event.target.value || null }, [])
        }
      />
    ) : null;
  if (input && today) {
    if (!open) return null;
    const valid = validateInstalmentForm(
      { ...form, name: form.name.trim() || "…" },
      lineId,
    );
    const first = [form.firstMonth, input.month].sort()[1] ?? input.month;
    const estimate = previewCreation(
      state,
      input,
      today,
      lineId,
      valid.ok ? { type: "instalment.create", body: valid.body } : null,
      first,
    );
    return (
      <div className={styles.editor}>
        <EditorHeader title="Achat en plusieurs fois" close={close} />
        <form
          ref={formRef}
          id={formId}
          noValidate
          onKeyDown={(e) => {
            if (e.key === "Escape" && !e.defaultPrevented) {
              e.preventDefault();
              close();
            }
          }}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <FormError message={formError} onRetry={() => void save()} />
          {invalid.region}
          <fieldset disabled={saving} className="min-w-0">
            <EditorAmount
              id={fieldId("total")}
              label="Montant total"
              value={form.total}
              readOnly={form.mode === "payments"}
              errorText={errors.total}
              onValueChange={(total, totalError) =>
                update({ ...form, total, totalError }, ["total", "count"])
              }
            />
            <ResultStrip
              sentence={preview ?? "au total"}
              kind="planned"
              className="pt-1 pb-0 [&_p]:text-body-large [&_p]:text-on-surface-variant"
            />
            <div className={styles.fields}>
              <TextField
                id={fieldId("name")}
                label="Nom"
                hint="Ordinateur"
                hintAtRest
                value={form.name}
                autoComplete="off"
                errorText={errors.name}
                onChange={(e) =>
                  update({ ...form, name: e.target.value }, ["name"])
                }
              />
              <Select
                id={fieldId("count")}
                label="Payé en"
                options={Array.from({ length: 119 }, (_, i) => ({
                  value: String(i + 2),
                  label: `${i + 2} fois`,
                }))}
                value={form.count}
                errorText={errors.count}
                onChange={(e) =>
                  update(setInstalmentCount(form, e.target.value), [
                    "count",
                    "payments",
                  ])
                }
              />
              <Select
                label="À partir de"
                options={monthOptions(current, 12, 24)}
                value={form.firstMonth}
                onChange={(e) =>
                  update(
                    { ...form, firstMonth: e.target.value as MonthKey },
                    [],
                  )
                }
              />
              <Select
                id={fieldId("dueDay")}
                label="Prélevé le"
                value={form.dueDay}
                options={DAYS}
                errorText={errors.dueDay}
                onChange={(e) =>
                  update({ ...form, dueDay: e.target.value }, ["dueDay"])
                }
              />
              <Select
                id={fieldId("groupId")}
                label="Groupe"
                value={form.groupId}
                options={liveGroups.map((g) => ({
                  value: g.id,
                  label: g.name,
                }))}
                errorText={errors.groupId}
                onChange={(e) =>
                  update({ ...form, groupId: e.target.value }, ["groupId"])
                }
              />
            </div>
            <EditorMore open={more} setOpen={setMore}>
              <div className={styles.fields}>
                {accountField}
                {modePicker}
                {paymentFields}
              </div>
            </EditorMore>
          </fieldset>
        </form>
        <EditorTray
          formId={formId}
          current={current}
          month={first}
          pocket={estimate?.pocket ?? null}
          displayPocket={estimate?.first}
          onPreview={onPreview}
          saving={saving}
          add
          disabled={form.mode === "count" && form.total === null}
          cancel={close}
        />
        <DiscardDialog
          open={confirmLeave}
          onContinue={() => setConfirmLeave(false)}
          onDiscard={() => {
            setConfirmLeave(false);
            onClose();
          }}
        />
      </div>
    );
  }
  const formBody = (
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
      {modePicker}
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
      {paymentFields}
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
      {accountField}
      {form.mode === "payments" && form.total !== null ? (
        <p className="text-body-medium text-on-surface-variant">
          <MoneyInText
            text={`Montant total ${formatMoney(form.total)}`}
            pencil
          />
        </p>
      ) : null}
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

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={INSTALMENT_TITLE}
      form
      footer={<ResultStrip sentence={preview ?? undefined} kind="planned" />}
      actions={
        <>
          <Button variant="text" onClick={close}>
            Annuler
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            Enregistrer
          </Button>
        </>
      }
    >
      {open ? formBody : null}
    </Dialog>
  );
}
