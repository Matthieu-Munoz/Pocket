"use client";

import type { MonthKey } from "@pocket/shared";
import {
  FREQUENCY_LABELS,
  type Id,
  newId,
  type SetAsideResponse,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { MoneyField } from "@/ui/system/money-field";
import { RadioGroup } from "@/ui/system/radio-group";
import { Select } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import { DiscardDialog } from "./discard-dialog";
import { FormError, useDialogGuard, useInvalidSubmit } from "./form-feedback";
import {
  billMonthOptions,
  fromMonthOptions,
  potSelectValue,
  SET_ASIDE_FIELDS,
  SET_ASIDE_FREQUENCIES,
  type SetAsideContext,
  type SetAsideErrors,
  type SetAsideField,
  type SetAsideForm,
  type SetAsideFrequency,
  type SetAsideIds,
  type SetAsideSaveState,
  sendSetAside,
  setAsideFormView,
  setSetAsideBill,
  setSetAsidePot,
  validateSetAsideForm,
} from "./set-aside-form";

export const SET_ASIDE_TITLE = "Provision";

const FREQUENCY_OPTIONS = SET_ASIDE_FREQUENCIES.map((f) => ({
  value: f,
  label: FREQUENCY_LABELS[f],
}));

export type SetAsideDialogProps = {
  /** The form to open with (empty, or a bill's _Mettre de côté chaque mois_); null: closed. */
  initial: SetAsideForm | null;
  ctx: SetAsideContext;
  onClose: () => void;
  /** The bill, the savings line and the pot made (and the bill's own line archived). */
  onSaved: (made: SetAsideResponse) => Promise<void> | void;
};

/**
 * _Provision_ (plan.md § Set-aside (provision)): the bill, its pot (an
 * existing one or _Nouvelle poche dans …_), _À mettre de côté_ proposed from
 * the cycle (or the catch-up, to pick), _depuis_, and _Pocket crée :_ the
 * objects `POST lines/set-aside` makes (archiving the bill's own line in the
 * same write, from _Mettre de côté chaque mois_).
 */
export function SetAsideDialog(props: SetAsideDialogProps) {
  return (
    <Dialog
      open={props.initial !== null}
      onClose={props.onClose}
      title={SET_ASIDE_TITLE}
      form
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
    >
      {props.initial ? (
        <SetAsideDialogForm {...props} initial={props.initial} />
      ) : null}
    </Dialog>
  );
}

function SetAsideDialogForm({
  initial,
  ctx,
  onClose,
  onSaved,
}: SetAsideDialogProps & { initial: SetAsideForm }) {
  const formId = useId();
  const fieldId = (f: SetAsideField) => `${formId}-${f}`;
  const formRef = useRef<HTMLFormElement>(null);
  // Once per dialog: a retry after a lost answer names the same pot, bill
  // and savings line, which the server returns instead of writing twice.
  const [ids] = useState<SetAsideIds>(() => ({
    potId: newId() as Id,
    billId: newId() as Id,
    savingsLineId: newId() as Id,
  }));
  const [form, setForm] = useState<SetAsideForm>(initial);
  const [errors, setErrors] = useState<SetAsideErrors>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // An answer lost (no connection, a 5xx): the set-aside may be on the
  // server, so the fields lock and _Réessayer_ sends the same body.
  const saved = useRef<SetAsideSaveState>({ sent: null });
  const [locked, setLocked] = useState(false);
  const readOnly = saving || locked;
  const [confirmLeave, setConfirmLeave] = useState(false);
  const invalid = useInvalidSubmit();

  const dirty = form !== initial;
  const close = () => (dirty ? setConfirmLeave(true) : onClose());
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave(true));

  const update = (next: SetAsideForm, cleared: SetAsideField[]) => {
    setForm(next);
    if (cleared.some((f) => errors[f])) {
      setErrors((e) => {
        const rest = { ...e };
        for (const f of cleared) delete rest[f];
        return rest;
      });
    }
  };

  const view = setAsideFormView(form, ctx);
  const liveGroups = ctx.groups.filter((g) => g.archivedAt === null);
  const payingAccounts = ctx.accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );
  const months = billMonthOptions(form);
  const fromMonths = fromMonthOptions(form);
  // The catch-up is a choice (plan.md): the cycle's figure or the catch-up's.
  const pick =
    view.catchUp && form.monthly === view.catchUp.monthly ? "catchUp" : "cycle";

  const save = async () => {
    if (saving) return;
    setFormError(null);
    const result = validateSetAsideForm(form, ctx, ids);
    if (!result.ok) {
      setErrors(result.errors);
      invalid.report(
        SET_ASIDE_FIELDS.filter((f) => result.errors[f]).map(fieldId),
      );
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const made = await sendSetAside(result.body, saved.current, (body) =>
        api.linesSetAside({ body }),
      );
      setLocked(false);
      // The dialog stays saving until the screen is done with what was made.
      await onSaved(made);
    } catch (error) {
      setLocked(saved.current.sent !== null);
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
        id={fieldId("billName")}
        label={"Pour quelle charge\u202f?"}
        value={form.billName}
        autoComplete="off"
        readOnly={readOnly}
        errorText={errors.billName}
        onChange={(event) =>
          update({ ...form, billName: event.target.value }, ["billName"])
        }
      />
      <MoneyField
        id={fieldId("billAmount")}
        label="Montant"
        value={form.billAmount}
        readOnly={readOnly}
        errorText={errors.billAmount}
        onValueChange={(billAmount, billAmountError) =>
          update(setSetAsideBill(form, { billAmount, billAmountError }), [
            "billAmount",
            "monthly",
          ])
        }
      />
      <Select
        label="Fréquence"
        options={FREQUENCY_OPTIONS}
        value={form.frequency}
        readOnly={readOnly}
        onChange={(event) =>
          update(
            setSetAsideBill(form, {
              frequency: event.target.value as SetAsideFrequency,
            }),
            [],
          )
        }
      />
      <Select
        label="Mois"
        options={months}
        value={form.billMonth}
        readOnly={readOnly}
        onChange={(event) =>
          update(
            setSetAsideBill(form, {
              billMonth: event.target.value as MonthKey,
            }),
            [],
          )
        }
      />
      <TextField
        id={fieldId("billDueDay")}
        label="Prélevé le"
        value={form.billDueDay}
        inputMode="numeric"
        autoComplete="off"
        short
        readOnly={readOnly}
        supportingText="du mois"
        errorText={errors.billDueDay}
        onChange={(event) =>
          update({ ...form, billDueDay: event.target.value }, ["billDueDay"])
        }
      />
      <Select
        id={fieldId("billGroupId")}
        label="Groupe"
        options={[
          ...(form.billGroupId === ""
            ? [{ value: "", label: "", disabled: true }]
            : []),
          ...liveGroups.map((g) => ({ value: g.id, label: g.name })),
        ]}
        value={form.billGroupId}
        readOnly={readOnly}
        errorText={errors.billGroupId}
        onChange={(event) =>
          update({ ...form, billGroupId: event.target.value }, ["billGroupId"])
        }
      />
      {payingAccounts.length > 0 ? (
        <Select
          label="Compte"
          options={payingAccounts.map((a) => ({ value: a.id, label: a.name }))}
          value={form.accountId ?? payingAccounts[0]?.id ?? ""}
          readOnly={readOnly}
          onChange={(event) =>
            update({ ...form, accountId: event.target.value || null }, [])
          }
        />
      ) : null}
      <Select
        id={fieldId("pot")}
        label="Poche"
        options={view.potOptions}
        value={potSelectValue(form)}
        readOnly={readOnly}
        errorText={errors.pot}
        onChange={(event) =>
          update(setSetAsidePot(form, event.target.value), ["pot"])
        }
      />
      <MoneyField
        id={fieldId("monthly")}
        label="À mettre de côté"
        supportingText="par mois"
        value={form.monthly}
        readOnly={readOnly}
        errorText={errors.monthly}
        onValueChange={(monthly) =>
          update({ ...form, monthly, monthlyTyped: true }, ["monthly"])
        }
      />
      {view.catchUp && view.proposed ? (
        <RadioGroup
          legend="À mettre de côté"
          value={pick}
          options={[
            { value: "cycle", label: view.proposed, disabled: readOnly },
            {
              value: "catchUp",
              label: view.catchUp.text,
              disabled: readOnly,
            },
          ]}
          onChange={(value) =>
            readOnly ||
            update(
              {
                ...form,
                monthly:
                  value === "catchUp"
                    ? (view.catchUp?.monthly ?? form.monthly)
                    : setSetAsideBill({ ...form, monthlyTyped: false }, {})
                        .monthly,
                monthlyTyped: true,
              },
              ["monthly"],
            )
          }
        />
      ) : null}
      <Select
        label="depuis"
        options={fromMonths}
        value={form.fromMonth}
        readOnly={readOnly}
        onChange={(event) =>
          update(
            setSetAsideBill(form, {
              fromMonth: event.target.value as MonthKey,
            }),
            [],
          )
        }
      />
      {view.summary.lines.length > 0 ? (
        <div aria-live="polite" className="text-body-medium text-on-surface">
          <p>{view.summary.title}</p>
          {view.summary.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : null}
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
