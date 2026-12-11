"use client";

import {
  type AccountWithBalance,
  addMonths,
  capitalize,
  DATED_LINE_KINDS,
  type EditorMonthAmount,
  editorSummary,
  FREQUENCIES,
  FREQUENCY_LABELS,
  type Group,
  type Id,
  type Line,
  type LineKind,
  type MonthKey,
  type MonthStartRule,
  monthName,
  monthsBetween,
  NBSP,
  newId,
  type PotWithBalance,
  WEEK_DAY_OPTIONS,
} from "@pocket/shared";
import {
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuSection } from "@/ui/system/menu";
import { MoneyField } from "@/ui/system/money-field";
import { RadioGroup } from "@/ui/system/radio-group";
import { Select, type SelectOption } from "@/ui/system/select";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import { createOrPatch } from "./create-or-patch";
import { DiscardDialog } from "./discard-dialog";
import { invalidFields } from "./form-errors";
import { FormError, useDialogGuard, useInvalidSubmit } from "./form-feedback";
import {
  defaultAutomatic,
  formChanged,
  formWithFrequency,
  type LineErrors,
  type LineField,
  type LineForm,
  lineBody,
  monthOptions,
  validateLineForm,
} from "./line-form";

/** _Genre_ radio group, in the glossary's order. */
const KIND_OPTIONS: { value: LineKind; label: string }[] = [
  { value: "income", label: "Revenu" },
  { value: "bill", label: "Charge" },
  { value: "spending", label: "Dépense courante" },
  { value: "savings", label: "Épargne" },
];

/** The due-day field's label by kind (plan.md § Fields by kind). */
const DAY_LABELS: Partial<Record<LineKind, string>> = {
  income: "Reçu le",
  bill: "Prélevé le",
  savings: "Versé le",
};

const FREQUENCY_OPTIONS: SelectOption[] = FREQUENCIES.map((f) => ({
  value: f,
  label: FREQUENCY_LABELS[f],
}));

/** _Jour_ (weekly lines): _Pas de jour fixe_ is the empty value. */
const WEEK_DAY_SELECT_OPTIONS: SelectOption[] = WEEK_DAY_OPTIONS.map((o) => ({
  value: o.value === null ? "" : String(o.value),
  label: o.label,
}));

const MONTH_OF_YEAR_OPTIONS: SelectOption[] = Array.from(
  { length: 12 },
  (_, i) => ({
    value: String(i + 1),
    label: capitalize(monthName(i + 1, "long")),
  }),
);

export type LineEditorProps = {
  /** Editing a stored line; creating when absent. */
  lineId?: Id;
  initial: LineForm;
  /** The pane's title: the line's name, or _Nouvelle ligne_. */
  title?: string;
  groups: Group[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  rules: MonthStartRule[];
  /** The month chosen in Plan (weekly lines convert to it). */
  month: MonthKey;
  current: MonthKey;
  /** Focus _Nom_ when the editor opens (Enter on a row, a new line). */
  autoFocus?: boolean;
  /** Shows _Enregistrer et ajouter_ (setup step 5). */
  saveAndAdd?: boolean;
  /**
   * An existing line in Plan (audit P11): _Montant_ and _Fréquence_ first,
   * then _Nom_, _Genre_ collapsed to one row with _Changer_, _Groupe_.
   * Otherwise a new line's order: _Nom_, the _Genre_ radio group, _Groupe_,
   * then _Montant_ and _Fréquence_ (setup keeps it for every line).
   */
  amountFirst?: boolean;
  /**
   * The line in the month selected in Plan (`PlannedLine`): the sentence
   * names that month's amount when a carry or an override changes it (P10).
   */
  monthAmount?: EditorMonthAmount;
  /**
   * The `more_vert` menu (plan.md § Line editor): move, archive, then a
   * one-line group's _Groupe_ section (P4); delete last after a divider.
   */
  menu?: MenuSection[];
  /** After the fields, before the buttons: _Montants différents_. */
  children?: ReactNode;
  onClose: () => void;
  /**
   * Escape in the pane, after the unsaved-changes check. From large Plan
   * keeps the selection and focuses the row (patterns § Keyboard); defaults
   * to `onClose`.
   */
  onEscape?: () => void;
  onSaved: (line: Line, again: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
};

/** The fields in the order the form shows them, for focus on an invalid submit. */
const FIELD_ORDER: readonly LineField[] = [
  "name",
  "groupId",
  "amount",
  "frequency",
  "weekDay",
  "anchorMonth",
  "dueDay",
  "potId",
  "endMonth",
];

/** An existing line's order in Plan (P11): the amount and its schedule first. */
const AMOUNT_FIRST_ORDER: readonly LineField[] = [
  "amount",
  "frequency",
  "weekDay",
  "anchorMonth",
  "dueDay",
  "name",
  "groupId",
  "potId",
  "endMonth",
];

/**
 * The month's amount for the sentence as the form now stands: kept while the
 * schedule is the stored one; a monthly line's edited amount moves a carried
 * month with it; otherwise (a new frequency or day, a weekly line's new
 * amount) the month can't be told without the engine, so the sentence keeps
 * to the usual schedule.
 */
export function monthAmountFor(
  monthAmount: EditorMonthAmount | undefined,
  start: LineForm,
  form: LineForm,
): EditorMonthAmount | undefined {
  if (!monthAmount || form.amount === null) return undefined;
  if (form.frequency !== start.frequency || form.weekDay !== start.weekDay)
    return undefined;
  if (form.amount === start.amount) return monthAmount;
  if (form.frequency === "weekly") return undefined;
  return monthAmount.override === null
    ? { ...monthAmount, planned: form.amount }
    : monthAmount;
}

/** Behind _Plus d’options_ (plan.md § Line editor). */
const MORE_FIELDS: readonly LineField[] = ["endMonth"];

/**
 * The line editor (plan.md § Line editor): the live schedule summary, the
 * fields the kind uses, _Enregistrer_ at the bottom. Validation runs on
 * submit with the shared schema, then live on every change; the server's
 * errors stay on the form with every value kept.
 */
export function LineEditor({
  lineId,
  initial,
  title,
  groups,
  accounts,
  pots,
  rules,
  month,
  current,
  autoFocus = false,
  saveAndAdd = false,
  amountFirst = false,
  monthAmount,
  menu,
  children,
  onClose,
  onEscape,
  onSaved,
  onDirtyChange,
}: LineEditorProps) {
  const uid = useId();
  const fieldId = (field: LineField) => `${uid}-${field}`;
  const formRef = useRef<HTMLFormElement>(null);
  const formId = `${uid}-form`;
  const [start, setStart] = useState(initial);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<LineErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const invalid = useInvalidSubmit();
  // patterns § Required and optional fields: start and end month, the
  // automatic flag, rollover and the default account wait behind it.
  const [moreOptions, setMoreOptions] = useState(false);
  /** What leaving by the editor's own buttons does once _Abandonner_ is pressed. */
  const [confirmLeave, setConfirmLeave] = useState<"close" | "escape" | null>(
    null,
  );
  const [lastAgain, setLastAgain] = useState(false);
  // A new line's id, chosen once per editor: pressing Enregistrer again after
  // a lost response patches the line the first press stored.
  const [newLineId] = useState(newId);
  // P11: an existing line's _Genre_ is one row until _Changer_ opens it.
  const [kindOpen, setKindOpen] = useState(!amountFirst);
  const kindRef = useRef<HTMLDivElement>(null);
  const focusKind = useRef(false);
  useEffect(() => {
    if (!kindOpen || !focusKind.current) return;
    focusKind.current = false;
    kindRef.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, [kindOpen]);
  const order = amountFirst ? AMOUNT_FIRST_ORDER : FIELD_ORDER;

  const dirty = formChanged(start, form);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Every other way out (any in-app link, Back, Forward) asks through the
  // app-wide guard (patterns § Leaving unsaved changes). Mid-save nothing
  // asks: the save then lands on Plan.
  useLeaveGuard(dirty && !saving);

  const discardChanges = () => {
    setForm(start);
    setErrors({});
    setSubmitted(false);
  };
  // Leaving with changes went through _Abandonner_, and Next keeps the page's
  // state in a hidden Activity, whose effects are cleaned up as it hides:
  // drop the edits then, or Back would bring them back.
  const leaving = useRef({ pending: false, discard: discardChanges });
  useEffect(() => {
    leaving.current = { pending: dirty && !saving, discard: discardChanges };
  });
  useEffect(
    () => () => {
      if (leaving.current.pending) leaving.current.discard();
    },
    [],
  );

  // Closing the tab or reloading with changes: the browser's own prompt
  // (setup's editor has no app-wide guard around it).
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: on open only
  useEffect(() => {
    if (autoFocus)
      document
        .getElementById(fieldId(amountFirst ? "amount" : "name"))
        ?.focus();
  }, []);

  // Escape on setup's dialog asks before dropping changes too.
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave("close"));

  // patterns § Saving states: the fields are read-only while saving.
  const update = (patch: Partial<LineForm>) => {
    if (saving) return;
    const next = { ...form, ...patch };
    setForm(next);
    if (submitted) {
      const result = validateLineForm(next);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const dated = DATED_LINE_KINDS.includes(form.kind);
  const usablePots = pots.filter((p) => p.archivedAt === null);
  const payingAccounts = accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );

  const months = useMemo(() => {
    const values = [
      form.startMonth,
      form.endMonth,
      form.firstMonth,
      form.onceMonth,
    ].filter((m): m is MonthKey => m !== null);
    // Month keys sort as strings: the first and last of the list widen the range.
    const sorted = [
      addMonths(current, -24),
      ...values,
      addMonths(current, 36),
    ].sort();
    const lo = sorted[0] ?? current;
    const hi = sorted[sorted.length - 1] ?? current;
    return monthOptions(
      current,
      monthsBetween(lo, current),
      monthsBetween(current, hi),
    );
  }, [
    current,
    form.startMonth,
    form.endMonth,
    form.firstMonth,
    form.onceMonth,
  ]);

  const summary =
    form.amount !== null
      ? editorSummary(
          {
            ...lineBody(form),
            amount: form.amount,
            dueDay: Number.parseInt(form.dueDay, 10) || null,
          } as unknown as Parameters<typeof editorSummary>[0],
          { month, current, rules },
          monthAmountFor(monthAmount, start, form),
        )
      : null;

  const save = async (again: boolean) => {
    if (saving) return;
    setLastAgain(again);
    setFormError(null);
    const result = validateLineForm(form);
    setSubmitted(true);
    if (!result.ok) {
      setErrors(result.errors);
      const fields = invalidFields(order, result.errors);
      if (fields.some((f) => MORE_FIELDS.includes(f))) setMoreOptions(true);
      invalid.report(fields.map(fieldId));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const { body } = result;
      const id = lineId ?? newLineId;
      const line = lineId
        ? await api.linesPatch({ params: { id }, body })
        : await createOrPatch({
            id,
            list: async () => (await api.linesList()).lines,
            create: () => api.linesCreate({ body: { ...body, id } }),
            patch: () => api.linesPatch({ params: { id }, body }),
          });
      setStart(form);
      onSaved(line, again);
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const nameField = (
    <TextField
      id={fieldId("name")}
      label="Nom"
      value={form.name}
      autoComplete="off"
      readOnly={saving}
      errorText={errors.name}
      onChange={(event) => update({ name: event.target.value })}
    />
  );

  // _Genre_: the radio group, or for an existing line in Plan one row with
  // _Changer_, which opens the group in place, focus on the selected option.
  const kindLabel =
    KIND_OPTIONS.find((o) => o.value === form.kind)?.label ?? "";
  const kindField = kindOpen ? (
    <div ref={kindRef}>
      <RadioGroup
        legend="Genre"
        options={KIND_OPTIONS}
        value={form.kind}
        onChange={(kind) =>
          update({
            kind,
            // Compatible values stay: between dated kinds, _Automatique_ too.
            automatic:
              DATED_LINE_KINDS.includes(kind) && dated
                ? form.automatic
                : defaultAutomatic(kind),
            potId:
              kind === "savings"
                ? (form.potId ?? usablePots[0]?.id ?? null)
                : form.potId,
          })
        }
        className="mb-2"
      />
    </div>
  ) : (
    <div className="mb-2 flex flex-col">
      <span
        aria-hidden="true"
        className="text-title-small text-on-surface-variant"
      >
        Genre
      </span>
      <div className="flex min-h-12 items-center gap-2">
        <p className="min-w-0 flex-1 text-body-large text-on-surface">
          <span aria-hidden="true">{kindLabel}</span>
          <span className="sr-only">{`Genre${NBSP}: ${kindLabel}`}</span>
        </p>
        <Button
          variant="text"
          aria-label="Changer le genre"
          disabled={saving}
          onClick={() => {
            focusKind.current = true;
            setKindOpen(true);
          }}
        >
          Changer
        </Button>
      </div>
    </div>
  );

  const groupField = (
    <Select
      id={fieldId("groupId")}
      label="Groupe"
      options={groups.map((g) => ({ value: g.id, label: g.name }))}
      value={form.groupId}
      errorText={errors.groupId}
      onChange={(event) => update({ groupId: event.target.value })}
    />
  );

  const amountField = (
    <MoneyField
      id={fieldId("amount")}
      label="Montant"
      value={form.amount}
      readOnly={saving}
      errorText={errors.amount}
      onValueChange={(amount, amountError) => update({ amount, amountError })}
    />
  );

  const scheduleFields = (
    <>
      <Select
        id={fieldId("frequency")}
        label="Fréquence"
        options={FREQUENCY_OPTIONS}
        value={form.frequency}
        readOnly={saving}
        errorText={errors.frequency}
        onChange={(event) =>
          update(
            formWithFrequency(
              form,
              event.target.value as LineForm["frequency"],
            ),
          )
        }
      />

      {form.frequency === "weekly" ? (
        <Select
          id={fieldId("weekDay")}
          label="Jour"
          options={WEEK_DAY_SELECT_OPTIONS}
          value={form.weekDay === null ? "" : String(form.weekDay)}
          readOnly={saving}
          errorText={errors.weekDay}
          onChange={(event) =>
            update({
              weekDay:
                event.target.value === "" ? null : Number(event.target.value),
            })
          }
        />
      ) : null}

      {form.frequency === "yearly" ? (
        <Select
          id={fieldId("anchorMonth")}
          label="Mois"
          options={MONTH_OF_YEAR_OPTIONS}
          value={String(form.yearMonth)}
          onChange={(event) =>
            update({ yearMonth: Number(event.target.value) })
          }
        />
      ) : null}
      {form.frequency === "every2" ||
      form.frequency === "every3" ||
      form.frequency === "every6" ? (
        <Select
          id={fieldId("anchorMonth")}
          label="Premier mois"
          options={months}
          value={form.firstMonth}
          errorText={errors.anchorMonth}
          onChange={(event) =>
            update({ firstMonth: event.target.value as MonthKey })
          }
        />
      ) : null}
      {form.frequency === "once" ? (
        <Select
          id={fieldId("anchorMonth")}
          label="Mois"
          options={months}
          value={form.onceMonth}
          errorText={errors.anchorMonth}
          onChange={(event) =>
            update({ onceMonth: event.target.value as MonthKey })
          }
        />
      ) : null}

      {dated ? (
        <TextField
          id={fieldId("dueDay")}
          label={DAY_LABELS[form.kind] ?? "Prélevé le"}
          value={form.dueDay}
          inputMode="numeric"
          autoComplete="off"
          short
          readOnly={saving}
          supportingText="du mois"
          errorText={errors.dueDay}
          onChange={(event) => update({ dueDay: event.target.value })}
        />
      ) : null}
    </>
  );

  const close = () => {
    if (dirty) setConfirmLeave("close");
    else onClose();
  };
  const leaveByEscape = () => {
    if (dirty) setConfirmLeave("escape");
    else (onEscape ?? onClose)();
  };

  return (
    <div className="flex min-h-full flex-col">
      {title !== undefined ? (
        <div className="flex items-center gap-1 pb-2">
          <IconButton icon="close" label="Fermer" onClick={close} />
          <h2 className="min-w-0 flex-1 truncate text-title-large text-on-surface">
            {title}
          </h2>
          {menu?.some((m) => m.items.length > 0) ? (
            <Menu sections={menu} />
          ) : null}
        </div>
      ) : null}

      <form
        ref={formRef}
        id={formId}
        noValidate
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && title !== undefined) {
            event.preventDefault();
            leaveByEscape();
          }
        }}
      >
        <p
          aria-live="polite"
          className="min-h-6 pb-2 text-body-large text-on-surface"
        >
          {summary}
        </p>

        <FormError message={formError} onRetry={() => void save(lastAgain)} />
        {invalid.region}

        {amountFirst ? (
          <>
            {amountField}
            {scheduleFields}
            {nameField}
            {kindField}
            {groupField}
          </>
        ) : (
          <>
            {nameField}
            {kindField}
            {groupField}
            {amountField}
            {scheduleFields}
          </>
        )}

        {form.kind === "savings" ? (
          <Select
            id={fieldId("potId")}
            label="Vers la poche"
            options={
              usablePots.length > 0
                ? usablePots.map((p) => ({ value: p.id, label: p.name }))
                : [{ value: "", label: "", disabled: true }]
            }
            value={form.potId ?? ""}
            errorText={errors.potId}
            onChange={(event) => update({ potId: event.target.value || null })}
          />
        ) : null}

        {form.kind === "bill" ? (
          <>
            <Switch
              label="Abonnement"
              checked={form.subscription}
              onChange={(subscription) => update({ subscription })}
            />
            {/* The switch's helper (subscriptions.md § Entry points). */}
            <Button
              variant="text"
              href="/subscriptions"
              // A way out of the form like any link: with changes the
              // app-wide guard asks first. Mid-save it does nothing, so the
              // save lands on Plan.
              disabled={saving}
              className="-ms-3 -mt-2 self-start"
            >
              Voir tous les abonnements
            </Button>
            <Switch
              label="Payé avec une poche"
              checked={form.paidFromPotId !== null}
              disabled={usablePots.length === 0}
              onChange={(on) =>
                update({
                  paidFromPotId: on ? (usablePots[0]?.id ?? null) : null,
                })
              }
            />
            {form.paidFromPotId !== null ? (
              <Select
                label="Poche"
                options={usablePots.map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
                value={form.paidFromPotId}
                onChange={(event) =>
                  update({ paidFromPotId: event.target.value || null })
                }
              />
            ) : null}
          </>
        ) : null}

        <Button
          variant="text"
          icon={moreOptions ? "expand_less" : "expand_more"}
          aria-expanded={moreOptions}
          aria-controls={`${uid}-more`}
          className="-ms-3 self-start"
          onClick={() => setMoreOptions((open) => !open)}
        >
          Plus d’options
        </Button>

        <div
          id={`${uid}-more`}
          className={cx("flex flex-col gap-2", !moreOptions && "hidden")}
        >
          {form.frequency !== "once" ? (
            <div className="flex flex-col">
              <Select
                label="À partir de"
                options={months}
                value={form.startMonth}
                onChange={(event) =>
                  update({ startMonth: event.target.value as MonthKey })
                }
              />
              <Select
                id={fieldId("endMonth")}
                label="Jusqu’à"
                options={[{ value: "", label: "Sans fin" }, ...months]}
                value={form.endMonth ?? ""}
                errorText={errors.endMonth}
                onChange={(event) =>
                  update({
                    endMonth: (event.target.value || null) as MonthKey | null,
                  })
                }
              />
            </div>
          ) : null}

          {dated ? (
            <Switch
              label="Automatique"
              supportingText="Enregistré tout seul le jour prévu."
              checked={form.automatic}
              onChange={(automatic) => update({ automatic })}
            />
          ) : null}
          {form.kind === "spending" ? (
            <Switch
              label="Reporter le reste au mois suivant"
              checked={form.rollover}
              onChange={(rollover) => update({ rollover })}
            />
          ) : null}
          {payingAccounts.length > 0 ? (
            <Select
              label="Compte par défaut"
              options={payingAccounts.map((a) => ({
                value: a.id,
                label: a.name,
              }))}
              value={form.defaultAccountId ?? payingAccounts[0]?.id ?? ""}
              onChange={(event) =>
                update({ defaultAccountId: event.target.value || null })
              }
            />
          ) : null}
        </div>
      </form>

      {/* After the form, not inside it: _Montants différents_ has its own
          dialog form, and forms don't nest. */}
      {children}

      {/* Pinned on the pane's own surface (bg-inherit found only transparent
          parents, so the fields showed through): the page's in Plan, the
          form dialog's in setup step 5. */}
      <div className="sticky bottom-0 mt-auto flex flex-wrap justify-end gap-2 bg-surface pt-4 pb-2 in-[.pocket-dialog]:bg-object">
        <Button variant="text" onClick={close}>
          Annuler
        </Button>
        {saveAndAdd ? (
          <Button
            variant="secondary"
            writes
            loading={saving && lastAgain}
            onClick={() => void save(true)}
          >
            Enregistrer et ajouter
          </Button>
        ) : null}
        <Button
          type="submit"
          form={formId}
          writes
          loading={saving && !lastAgain}
        >
          Enregistrer
        </Button>
      </div>

      <DiscardDialog
        open={confirmLeave !== null}
        onContinue={() => setConfirmLeave(null)}
        onDiscard={() => {
          const leave = confirmLeave;
          setConfirmLeave(null);
          if (leave === "escape" && onEscape) {
            // The pane stays: back to the stored values, then the row.
            discardChanges();
            onEscape();
          } else onClose();
        }}
      />
    </div>
  );
}
