"use client";

import {
  type Account,
  addMonths,
  capitalize,
  formatMonth,
  type Group,
  type Id,
  instalmentDraftCalendar,
  type Line,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLoadedState, useRun } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { MoneyField } from "@/ui/system/money-field";
import { Reveal } from "@/ui/system/reveal";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { Select } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import {
  type Creations,
  groupOptions,
  NEW_LABELS,
  pickOrCreate,
  withNew,
} from "./creations";
import styles from "./editor.module.css";
import {
  DAYS,
  EditorAmount,
  EditorHeader,
  EditorMore,
  type EditorPreviewProps,
  EditorTray,
  editorKeys,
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

/** The pane's title, or the dialog's that hosts it (Home's _Tester un achat_). */
export const INSTALMENT_PANE_TITLE = "Achat en plusieurs fois";

const MODES = [
  { value: "count", label: "Nombre de mois" },
  { value: "payments", label: "Chaque paiement" },
] as const;

export type InstalmentDialogProps = EditorPreviewProps & {
  input: NonNullable<EditorPreviewProps["input"]>;
  today: NonNullable<EditorPreviewProps["today"]>;
  /** In a dialog that holds the title (Home's _Tester un achat_): no pane header. */
  hosted?: boolean;
  current: MonthKey;
  groups: readonly Group[];
  accounts: readonly Account[];
  defaultAccountId: Id | null;
  /** What the pickers can make, over the draft; absent: only choose. */
  create?: Creations;
  /** What _Tester un achat_ already knows of it. */
  prefill?: InstalmentPrefill;
  onClose: () => void;
  /** The host's _Abandonner les modifications ?_, which outlives the pane. */
  ask?: (leave: () => void) => void;
  /** The line made: the screen refreshes and selects it. */
  onSaved: (line: Line) => void;
};

/**
 * _Achat en plusieurs fois_ (plan.md § Instalment purchase, audit P12): the
 * amount-first pane, _Nombre de mois_ or _Chaque paiement_ behind _Plus
 * d’options_, the month's margin in the tray, then `instalment.create` (one
 * bill line, automatic, with its overrides). Plan shows it as its detail
 * pane; Home's _Tester un achat_ hosts it in a dialog.
 */
export function InstalmentDialog({
  current,
  groups,
  accounts,
  defaultAccountId,
  create,
  prefill,
  hosted = false,
  ask,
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
      current: input.month,
      groups,
      defaultAccountId,
      prefill,
    });
    return prefill ? base : { ...base, count: "3", dueDay: "5" };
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
  // Clean as it goes: what its host asked about is no more.
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [onDirtyChange, dirty]);
  useLeaveGuard(dirty && !saving);
  const close = () => {
    if (!dirty) onClose();
    else if (ask) ask(onClose);
    else setConfirmLeave(true);
  };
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

  /** What a picker made, in the form as it is by then (the line editor's). */
  const now = useRef({ form, update });
  useLayoutEffect(() => {
    now.current = { form, update };
  });
  const updateNow = (
    patch: Partial<InstalmentForm>,
    cleared: InstalmentField[],
  ) => now.current.update({ ...now.current.form, ...patch }, cleared);

  const liveGroups = groups.filter((g) => g.archivedAt === null);
  const payingAccounts = accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );

  const save = async () => {
    if (saving) return;
    setFormError(null);
    const result = validateInstalmentForm(form, lineId);
    if (!result.ok) {
      setErrors(result.errors);
      const ids = INSTALMENT_FIELDS.filter(
        (f) => result.errors[f] && (form.mode === "count" || f !== "total"),
      );
      if (form.mode === "payments") setMore(true);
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

  const { months: paymentMonths } = instalmentDraftCalendar(form, input);
  const preview = instalmentFormPreview(form, paymentMonths);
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
  // One field per payment; those past a smaller count leave from their place.
  const most = useRef(0);
  most.current = Math.max(most.current, form.payments.length);
  const paymentFields = (
    <Reveal show={form.mode === "payments" && form.payments.length > 0}>
      <fieldset
        id={fieldId("payments")}
        tabIndex={-1}
        className="flex flex-col gap-3"
      >
        <legend className="mb-2 text-title-small text-on-surface-variant">
          Chaque paiement
        </legend>
        {Array.from({ length: most.current }, (_, i) => {
          const amount = form.payments[i] ?? null;
          const month = paymentMonths[i] ?? addMonths(form.firstMonth, i);
          return (
            <Reveal
              // biome-ignore lint/suspicious/noArrayIndexKey: one field per month, in order
              key={i}
              show={i < form.payments.length}
              className="[--reveal-gap:--spacing(3)]"
            >
              <MoneyField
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
            </Reveal>
          );
        })}
      </fieldset>
    </Reveal>
  );
  const accountField =
    payingAccounts.length > 0 ? (
      <Select
        label="Compte"
        options={withNew(
          payingAccounts.map((a) => ({ value: a.id, label: a.name })),
          NEW_LABELS.account,
          create?.account,
        )}
        value={form.accountId ?? payingAccounts[0]?.id ?? ""}
        readOnly={saving}
        onChange={(event) =>
          pickOrCreate(event.target.value, create?.account, (accountId) =>
            updateNow({ accountId: accountId || null }, []),
          )
        }
      />
    ) : null;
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
  const noAmount = form.mode === "count" && form.total === null;
  return (
    <div className={styles.editor} data-hosted={hosted || undefined}>
      {hosted ? null : (
        <EditorHeader title={INSTALMENT_PANE_TITLE} close={close} />
      )}
      <form
        ref={formRef}
        id={formId}
        noValidate
        onKeyDown={editorKeys(close, noAmount)}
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
            autoFocus={form.total === null}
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
              autoFocus={Boolean(prefill) && form.name === ""}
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
                update({ ...form, firstMonth: e.target.value as MonthKey }, [])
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
              options={groupOptions(liveGroups, create?.group)}
              errorText={errors.groupId}
              onChange={(e) =>
                pickOrCreate(e.target.value, create?.group, (groupId) =>
                  updateNow({ groupId }, ["groupId"]),
                )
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
        disabled={noAmount}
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
