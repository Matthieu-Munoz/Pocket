"use client";

import {
  type AccountWithBalance,
  addMonths,
  capitalize,
  DATED_LINE_KINDS,
  FREQUENCIES,
  type Group,
  type Id,
  type Line,
  type LineKind,
  type MonthKey,
  type MonthStartRule,
  monthName,
  monthsBetween,
  newId,
  type PotWithBalance,
} from "@pocket/shared";
import {
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, useApiErrorHandler } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { MoneyField } from "@/ui/system/money-field";
import { RadioGroup } from "@/ui/system/radio-group";
import { Select, type SelectOption } from "@/ui/system/select";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import { createOrPatch } from "./create-or-patch";
import { DiscardDialog } from "./discard-dialog";
import {
  defaultAutomatic,
  formChanged,
  type LineErrors,
  type LineField,
  type LineForm,
  lineBody,
  monthOptions,
  validateLineForm,
} from "./line-form";
import { editorSummary, FREQUENCY_LABELS } from "./schedule-summary";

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
  savings: "Viré le",
};

const FREQUENCY_OPTIONS: SelectOption[] = FREQUENCIES.map((f) => ({
  value: f,
  label: FREQUENCY_LABELS[f],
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
  /** Setup's short form: the optional fields wait behind _Plus d’options_. */
  compact?: boolean;
  /** Shows _Enregistrer et ajouter_ (setup step 5). */
  saveAndAdd?: boolean;
  /** The `more_vert` menu (archive, delete, move). */
  menu?: MenuItem[];
  /** After the fields, before the buttons: _Montants différents_. */
  children?: ReactNode;
  onClose: () => void;
  onSaved: (line: Line, again: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
};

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
  compact = false,
  saveAndAdd = false,
  menu,
  children,
  onClose,
  onSaved,
  onDirtyChange,
}: LineEditorProps) {
  const uid = useId();
  const fieldId = (field: LineField) => `${uid}-${field}`;
  const formRef = useRef<HTMLFormElement>(null);
  const formId = `${uid}-form`;
  const handleError = useApiErrorHandler();
  const [start, setStart] = useState(initial);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<LineErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [moreOptions, setMoreOptions] = useState(!compact);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [lastAgain, setLastAgain] = useState(false);
  // A new line's id, chosen once per editor: pressing Enregistrer again after
  // a lost response patches the line the first press stored.
  const [newLineId] = useState(newId);

  const dirty = formChanged(start, form);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Closing the tab or reloading with changes: the browser's own prompt.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const update = (patch: Partial<LineForm>) => {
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
      const n = Object.keys(result.errors).length;
      setAnnounce(`${n} champ${n > 1 ? "s" : ""} à corriger`);
      const first = document.getElementById(fieldId(result.first));
      first?.focus();
      first?.scrollIntoView({ block: "center" });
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
      const message = handleError(error);
      if (message) setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (dirty) setConfirmLeave(true);
    else onClose();
  };

  return (
    <div className="flex min-h-full flex-col">
      {title !== undefined ? (
        <div className="flex items-center gap-1 pb-2">
          <IconButton icon="close" label="Fermer" onClick={close} />
          <h2 className="min-w-0 flex-1 truncate text-title-large text-on-surface">
            {title}
          </h2>
          {menu && menu.length > 0 ? <Menu items={menu} /> : null}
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
            close();
          }
        }}
      >
        <p
          aria-live="polite"
          className="min-h-6 pb-2 text-body-large text-on-surface"
        >
          {summary}
        </p>

        {formError ? (
          <div
            role="alert"
            className="mb-2 flex flex-wrap items-center gap-2 rounded-medium bg-surface-container-high px-4 py-2 text-body-medium text-on-surface"
          >
            <span className="flex-1">{formError}</span>
            <Button variant="text" onClick={() => void save(lastAgain)}>
              Réessayer
            </Button>
          </div>
        ) : null}
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>

        <TextField
          id={fieldId("name")}
          label="Nom"
          value={form.name}
          autoComplete="off"
          readOnly={saving}
          errorText={errors.name}
          onChange={(event) => update({ name: event.target.value })}
        />

        <RadioGroup
          legend="Genre"
          options={KIND_OPTIONS}
          value={form.kind}
          onChange={(kind) =>
            update({
              kind,
              automatic: defaultAutomatic(kind),
              potId:
                kind === "savings"
                  ? (form.potId ?? usablePots[0]?.id ?? null)
                  : form.potId,
            })
          }
          className="mb-2"
        />

        <Select
          id={fieldId("groupId")}
          label="Groupe"
          options={groups.map((g) => ({ value: g.id, label: g.name }))}
          value={form.groupId}
          errorText={errors.groupId}
          onChange={(event) => update({ groupId: event.target.value })}
        />

        <MoneyField
          id={fieldId("amount")}
          label="Montant"
          value={form.amount}
          readOnly={saving}
          errorText={errors.amount}
          onValueChange={(amount, amountError) =>
            update({ amount, amountError })
          }
        />

        <Select
          id={fieldId("frequency")}
          label="Fréquence"
          options={FREQUENCY_OPTIONS}
          value={form.frequency}
          errorText={errors.frequency}
          onChange={(event) =>
            update({ frequency: event.target.value as LineForm["frequency"] })
          }
        />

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

        {compact ? (
          <Button
            variant="text"
            icon={moreOptions ? "expand_less" : "expand_more"}
            aria-expanded={moreOptions}
            className="self-start"
            onClick={() => setMoreOptions((open) => !open)}
          >
            Plus d’options
          </Button>
        ) : null}

        <div className={cx("flex flex-col gap-2", !moreOptions && "hidden")}>
          {form.frequency !== "once" ? (
            <div className="flex flex-col gap-x-4 min-[480px]:flex-row">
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
          {form.kind === "bill" ? (
            <Switch
              label="Abonnement"
              checked={form.subscription}
              onChange={(subscription) => update({ subscription })}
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
          {form.kind === "bill" ? (
            <>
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
        </div>
      </form>

      {/* After the form, not inside it: _Montants différents_ has its own
          dialog form, and forms don't nest. */}
      {children}

      <div className="sticky bottom-0 mt-auto flex flex-wrap justify-end gap-2 bg-inherit pt-4 pb-2">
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
