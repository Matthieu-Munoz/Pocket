"use client";

import type { MonthKey } from "@pocket/shared";
import {
  addMonths,
  FREQUENCY_LABELS,
  formatMoney,
  type Id,
  monthWords,
  newId,
  type SetAsideResponse,
} from "@pocket/shared";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLoadedState, useRun } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { MoneyField } from "@/ui/system/money-field";
import { RadioGroup } from "@/ui/system/radio-group";
import { Reveal } from "@/ui/system/reveal";
import { Select } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import {
  type Create,
  type Creations,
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
  previewCreation,
} from "./editor-parts";
import {
  billMonthOptions,
  fromMonthOptions,
  NEW_POT,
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

const FREQUENCY_OPTIONS = SET_ASIDE_FREQUENCIES.map((f) => ({
  value: f,
  label: FREQUENCY_LABELS[f],
}));

export type SetAsideDialogProps = EditorPreviewProps & {
  input: NonNullable<EditorPreviewProps["input"]>;
  today: NonNullable<EditorPreviewProps["today"]>;
  initial: SetAsideForm;
  ctx: SetAsideContext;
  /** What the pickers can make, over the draft; absent: only choose. */
  create?: Creations;
  /** The host's _Abandonner les modifications ?_, which outlives the pane. */
  ask?: (leave: () => void) => void;
  onClose: () => void;
  /** The bill, the savings line and the pot made (and the bill's own line archived). */
  onSaved: (made: SetAsideResponse) => Promise<void> | void;
};

/** Plan shares this pane between a new provision and an existing bill. */
export function SetAsideDialog({
  initial,
  ctx,
  create,
  ask,
  onClose,
  onSaved,
  input,
  today,
  onPreview,
  onDirtyChange,
}: SetAsideDialogProps) {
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
  // The monthly proposal needs to fund the first payment, even if it is
  // sooner than one cycle from now. A deliberate monthly edit always wins.
  function withCatchUp(next: SetAsideForm): SetAsideForm {
    if (next.monthlyTyped) return next;
    const catchUp = setAsideFormView(next, ctx).catchUp;
    return catchUp ? { ...next, monthly: catchUp.monthly } : next;
  }
  const [start] = useState<SetAsideForm>(() => {
    const defaults = {
      ...initial,
      billDueDay: initial.billDueDay || "5",
      billGroupId:
        initial.billGroupId ||
        input.lines.find((l) => l.kind === "bill" && !l.archivedAt)?.groupId ||
        ctx.groups[0]?.id ||
        "",
      savingsGroupId:
        initial.savingsGroupId ||
        input.lines.find((l) => l.kind === "savings" && !l.archivedAt)
          ?.groupId ||
        ctx.groups[0]?.id ||
        "",
    };
    const selected = initial.replacesLineId
      ? defaults
      : {
          ...defaults,
          current: input.month,
          firstBillMonth: addMonths(input.month, 1),
          billMonth: addMonths(input.month, 6),
          fromMonth: input.month,
        };
    return withCatchUp(selected);
  });
  const [form, setForm] = useState<SetAsideForm>(start);
  const state = useLoadedState();
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState<SetAsideErrors>({});
  const [saving, setSaving] = useState(false);
  const run = useRun();
  const [formError, setFormError] = useState<string | null>(null);
  // An answer lost (no connection, a 5xx): the set-aside may be on the
  // server, so the fields lock and _Réessayer_ sends the same body.
  const saved = useRef<SetAsideSaveState>({ sent: null });
  const [locked, setLocked] = useState(false);
  const readOnly = saving || locked;
  const [confirmLeave, setConfirmLeave] = useState(false);
  const invalid = useInvalidSubmit();

  const dirty = JSON.stringify(form) !== JSON.stringify(start);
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

  const update = (next: SetAsideForm, cleared: SetAsideField[]) => {
    setForm(withCatchUp(next));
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
    change: (form: SetAsideForm) => SetAsideForm,
    cleared: SetAsideField[],
  ) => now.current.update(change(now.current.form), cleared);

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
      if (result.errors.monthly) setMore(true);
      invalid.report(
        SET_ASIDE_FIELDS.filter((f) => result.errors[f]).map(fieldId),
      );
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const made = await sendSetAside(result.body, saved.current, (body) =>
        run({ type: "setAside.create", body }),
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

  const frequency = (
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
        readOnly={readOnly}
        onChange={(event) =>
          pickOrCreate(event.target.value, create?.account, (accountId) =>
            updateNow((f) => ({ ...f, accountId: accountId || null }), []),
          )
        }
      />
    ) : null;
  const details = (
    <>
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
      <Reveal show={Boolean(view.catchUp && view.proposed)}>
        {view.catchUp && view.proposed ? (
          <RadioGroup
            legend="Montants proposés"
            className="my-3"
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
      </Reveal>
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
      <Reveal show={view.summary.lines.length > 0}>
        <div className="text-body-medium text-on-surface">
          <p>{view.summary.title}</p>
          {view.summary.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </Reveal>
    </>
  );

  const valid = validateSetAsideForm(
    { ...form, billName: form.billName.trim() || "…" },
    ctx,
    ids,
  );
  const first = [form.fromMonth, input.month].sort()[1] ?? input.month;
  const estimate = previewCreation(
    state,
    input,
    today,
    ids.billId,
    valid.ok ? { type: "setAside.create", body: valid.body } : null,
    first,
  );
  const groupOptions = withNew(
    liveGroups.map((g) => ({ value: g.id, label: g.name })),
    NEW_LABELS.group,
    create?.group,
  );
  // A pot lives in a savings account: with none, _Nouveau compte_ makes it
  // and the pot goes in. With one, _Nouvelle poche dans …_ is already there.
  const createSavings = view.potOptions.some((o) => o.accountId)
    ? undefined
    : create?.savings;
  const newSavings: Create | undefined =
    createSavings &&
    ((then) => createSavings((id) => then(`${NEW_POT}:${id}`)));
  return (
    <div className={styles.editor}>
      <EditorHeader title="Nouvelle provision" close={close} />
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
        <fieldset disabled={readOnly} className="min-w-0">
          <EditorAmount
            id={fieldId("billAmount")}
            label="Montant"
            autoFocus={form.billAmount === null}
            value={form.billAmount}
            errorText={errors.billAmount}
            onValueChange={(billAmount, billAmountError) =>
              update(setSetAsideBill(form, { billAmount, billAmountError }), [
                "billAmount",
                "monthly",
              ])
            }
          />
          <ResultStrip
            sentence={
              form.monthly
                ? `à payer en ${monthWords(form.billMonth, ctx.current)}. Mets de côté ${formatMoney(form.monthly)} par mois.`
                : "la facture à préparer"
            }
            kind="planned"
            className="pt-1 pb-0 [&_p]:text-body-large [&_p]:text-on-surface-variant"
          />
          <div className={styles.fields}>
            <TextField
              id={fieldId("billName")}
              label="Nom"
              hint="Assurance auto"
              hintAtRest
              value={form.billName}
              autoComplete="off"
              errorText={errors.billName}
              onChange={(e) =>
                update({ ...form, billName: e.target.value }, ["billName"])
              }
            />
            <Select
              label="À payer en"
              options={months}
              value={form.billMonth}
              onChange={(e) =>
                update(
                  setSetAsideBill(form, {
                    billMonth: e.target.value as MonthKey,
                  }),
                  [],
                )
              }
            />
            <Select
              id={fieldId("billDueDay")}
              label="Prélevé le"
              value={form.billDueDay}
              options={DAYS}
              errorText={errors.billDueDay}
              onChange={(e) =>
                update({ ...form, billDueDay: e.target.value }, ["billDueDay"])
              }
            />
            <Select
              id={fieldId("billGroupId")}
              label="Groupe"
              value={form.billGroupId}
              options={groupOptions}
              errorText={errors.billGroupId}
              onChange={(e) =>
                pickOrCreate(e.target.value, create?.group, (billGroupId) =>
                  updateNow((f) => ({ ...f, billGroupId }), ["billGroupId"]),
                )
              }
            />
            <Select
              id={fieldId("pot")}
              label="Poche"
              options={withNew(
                [
                  // Nothing chosen yet: said, so the first press can choose.
                  ...(view.potOptions.length > 0
                    ? []
                    : [{ value: `${NEW_POT}:null`, label: "Choisir" }]),
                  ...view.potOptions,
                ],
                NEW_LABELS.account,
                newSavings,
              )}
              value={potSelectValue(form)}
              errorText={errors.pot}
              onChange={(e) =>
                pickOrCreate(e.target.value, newSavings, (value) =>
                  updateNow((f) => setSetAsidePot(f, value), ["pot"]),
                )
              }
            />
            {!view.potOptions.length && !newSavings ? (
              <Button variant="text" href="/accounts">
                Ajouter un compte épargne dans Comptes
              </Button>
            ) : null}
          </div>
          <EditorMore open={more} setOpen={setMore}>
            <div className={styles.fields}>
              {frequency}
              {accountField}
              <Select
                label="Groupe d’épargne"
                value={form.savingsGroupId}
                options={groupOptions}
                onChange={(e) =>
                  pickOrCreate(
                    e.target.value,
                    create?.group,
                    (savingsGroupId) =>
                      updateNow((f) => ({ ...f, savingsGroupId }), ["pot"]),
                  )
                }
              />
              {details}
            </div>
          </EditorMore>
        </fieldset>
      </form>
      <EditorTray
        formId={formId}
        current={ctx.current}
        month={first}
        pocket={estimate?.pocket ?? null}
        displayPocket={estimate?.first}
        onPreview={onPreview}
        saving={saving}
        add
        disabled={form.billAmount === null}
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
