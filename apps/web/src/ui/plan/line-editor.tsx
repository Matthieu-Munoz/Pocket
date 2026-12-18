"use client";

import {
  type AccountWithBalance,
  addMonths,
  capitalize,
  DATED_LINE_KINDS,
  type EditorMonthAmount,
  EXPENSE_TIMINGS,
  editorSummary,
  FREQUENCIES,
  FREQUENCY_LABELS,
  formatMoney,
  formWithKind,
  type Group,
  genreOfKind,
  type Id,
  kindOfGenre,
  kindOfTiming,
  LINE_GENRES,
  LINE_KIND_LABELS,
  type Line,
  type LineKind,
  liveClose,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  monthName,
  monthsBetween,
  NBSP,
  newId,
  type PotWithBalance,
  plannedIn,
  planOverrideAmount,
  TIMING_LEGEND,
  timingOfKind,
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
import { apiErrorMessage } from "@/lib/api";
import { useStoreWriter } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { invalidFields } from "@/ui/system/form-errors";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuSection } from "@/ui/system/menu";
import { MoneyField } from "@/ui/system/money-field";
import { RadioGroup } from "@/ui/system/radio-group";
import { Select, type SelectOption } from "@/ui/system/select";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import styles from "./editor.module.css";
import {
  DAYS,
  EditorAmount,
  EditorHeader,
  EditorMore,
  type EditorPreviewProps,
  EditorTray,
} from "./editor-parts";
import {
  formChanged,
  formWithFrequency,
  type LineErrors,
  type LineField,
  type LineForm,
  lineBody,
  monthOptions,
  validateLineForm,
} from "./line-form";
import { LinePreview, previewLine } from "./line-preview";
import { saveLine } from "./plan-writes";

/** The due-day field's label by kind (plan.md § Fields by kind). */
const DAY_LABELS: Partial<Record<LineKind, string>> = {
  income: "Reçu le",
  bill: "Prélevé le",
  savings: "Versé le",
};

/** _Chaque semaine_ is for _Au fil du mois_ only (plan.md § Fields by kind). */
const frequencyOptions = (kind: LineKind): SelectOption[] =>
  FREQUENCIES.filter((f) => f !== "weekly" || kind === "spending").map((f) => ({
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

export type LineEditorProps = EditorPreviewProps & {
  prefillAmount?: number;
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
   * In a dialog that holds the title (setup step 5): no pane header, not
   * the pane's full height, the tray always there and _Annuler_ closes.
   */
  hosted?: boolean;
  /**
   * Setup step 5 (setup.md § Step 5): no month scope (an amount changes the
   * line), no margin in the tray (the step's footer gives the full month's)
   * and no _Voir tous les abonnements_, so the step never leads out.
   */
  setup?: boolean;
  /**
   * An existing line in Plan (audit P11): _Montant_ and _Fréquence_ first,
   * then _Nom_, _Genre_ collapsed to one row with _Changer_, _Groupe_.
   * Otherwise a new line's order: _Nom_, _Genre_ and _Quand ?_, _Groupe_,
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

/**
 * Whether an amount edit can be scoped to the shown month (plan.md § Line
 * editor): a stored monthly or weekly line planned in an open month, its
 * schedule untouched. `scoped`: the amount changed, so the tray offers
 * _Dès [mois] / [Mois] seulement_; `skip`: 0 skips the month (an override).
 * In setup (setup.md § Step 5) there is no month scope: an amount changes the
 * line itself, and 0 is not a skipped month.
 */
export function lineScope({
  input,
  stored,
  start,
  form,
  setup = false,
}: {
  input: MonthInput | undefined;
  stored: Line | undefined;
  start: LineForm;
  form: LineForm;
  setup?: boolean;
}): { recurring: boolean; scoped: boolean; skip: boolean } {
  const recurring = Boolean(
    !setup &&
      input &&
      stored &&
      !liveClose(input.closes, input.month) &&
      plannedIn(stored, input.month, input) &&
      !stored.instalmentCount &&
      form.frequency === start.frequency &&
      (form.frequency === "monthly" || form.frequency === "weekly") &&
      form.weekDay === start.weekDay,
  );
  const scoped = recurring && start.amount !== form.amount;
  return { recurring, scoped, skip: scoped && form.amount === 0 };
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
  hosted = false,
  setup = false,
  amountFirst = false,
  monthAmount,
  menu,
  children,
  onClose,
  onEscape,
  onSaved,
  onDirtyChange,
  input,
  today,
  onPreview,
  prefillAmount,
}: LineEditorProps) {
  const uid = useId();
  const fieldId = (field: LineField) => `${uid}-${field}`;
  const formRef = useRef<HTMLFormElement>(null);
  const formId = `${uid}-form`;
  const stored = input?.lines.find((l) => l.id === lineId);
  const override = input?.overrides.find(
    (o) => o.lineId === lineId && o.month === input.month,
  );
  const [start, setStart] = useState<LineForm>(() =>
    !input
      ? initial
      : {
          ...initial,
          amount:
            initial.frequency === "monthly" &&
            !initial.instalmentCount &&
            override
              ? override.amount
              : initial.amount,
          ...(!lineId
            ? {
                dueDay: initial.dueDay || "5",
                potId:
                  initial.kind === "savings"
                    ? (initial.potId ??
                      pots.find((p) => p.archivedAt === null)?.id ??
                      null)
                    : null,
              }
            : {}),
        },
  );
  const [form, setForm] = useState<LineForm>(() =>
    prefillAmount === undefined ? start : { ...start, amount: prefillAmount },
  );
  const [only, setOnly] = useState(false);
  const amountChanged = start.amount !== form.amount;
  const { recurring, scoped, skip } = lineScope({
    input,
    stored,
    start,
    form,
    setup,
  });
  // A stored override is the displayed value. Metadata edits must never
  // promote it to a new base or overwrite an unrelated month's amount.
  const forSave = (next: LineForm) =>
    stored && (next.amount === start.amount || (next.amount === 0 && recurring))
      ? { ...next, amount: stored.amount }
      : next;
  const [errors, setErrors] = useState<LineErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const writer = useStoreWriter();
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
  const preview = useMemo(
    () =>
      input && today
        ? previewLine(
            input,
            !amountChanged && stored
              ? { ...form, amount: stored.amount }
              : form,
            lineId ?? newLineId,
            today,
            scoped && (only || skip),
            !scoped,
          )
        : null,
    [
      input,
      today,
      form,
      lineId,
      newLineId,
      only,
      skip,
      scoped,
      amountChanged,
      stored,
    ],
  );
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
    setOnly(false);
    setFormError(null);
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
        .getElementById(fieldId(input || amountFirst ? "amount" : "name"))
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
      const result = validateLineForm(forSave(next));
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
          { month, current, rules, accounts },
          monthAmountFor(monthAmount, start, form),
        )
      : null;

  const save = async (again: boolean) => {
    if (saving) return;
    setLastAgain(again);
    setFormError(null);
    if (input && lineId && !dirty) return;
    const result = validateLineForm(forSave(form));
    setSubmitted(true);
    if (!result.ok) {
      setErrors(result.errors);
      const fields = invalidFields(order, result.errors);
      if (
        fields.some(
          (f) =>
            MORE_FIELDS.includes(f) ||
            Boolean(lineId && f === "name") ||
            Boolean(input && form.kind === "savings" && f === "groupId"),
        )
      )
        setMoreOptions(true);
      invalid.report(fields.map(fieldId));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const { body } = result;
      if (skip && stored && input && preview) {
        if (formChanged({ ...start, amount: 0 }, form)) {
          setFormError(
            "Enregistre les autres changements avant de passer ce mois à zéro.",
          );
          return;
        }
        await writer.run({
          type: "lineOverride.put",
          lineId: stored.id,
          month: input.month,
          body: { amount: planOverrideAmount(input, preview.draft) },
        });
        setStart(form);
        onSaved(stored, false);
        return;
      }
      const line = await saveLine(writer, {
        scope: scoped && input ? { month: input.month, only } : undefined,
        lineId: lineId ?? null,
        id: lineId ?? newLineId,
        body,
      });
      setStart(form);
      setOnly(false);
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

  // _Genre_, then for a _Dépense_ its _Quand ?_ (owner round 3): two radio
  // groups, or for an existing line in Plan one row with _Changer_, which
  // opens them in place, focus on the selected _Genre_.
  const kindLabel = LINE_KIND_LABELS[form.kind];
  const timing = timingOfKind(form.kind);
  const setKind = (kind: LineKind) =>
    update(formWithKind(form, kind, usablePots[0]?.id ?? null));
  const kindField = kindOpen ? (
    <div ref={kindRef}>
      <RadioGroup
        legend="Genre"
        options={LINE_GENRES}
        value={genreOfKind(form.kind)}
        onChange={(genre) => setKind(kindOfGenre(genre, form))}
        className="mb-2"
      />
      {timing ? (
        <RadioGroup
          legend={TIMING_LEGEND}
          options={EXPENSE_TIMINGS}
          value={timing}
          onChange={(when) => setKind(kindOfTiming(when))}
          className="mb-2"
        />
      ) : null}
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
      options={groups.map((g) => {
        const total =
          input && g.id === form.groupId ? preview?.groupTotal : null;
        const show =
          total != null &&
          input?.lines.some(
            (l) =>
              l.groupId === g.id &&
              l.id !== lineId &&
              plannedIn(l, preview?.displayMonth ?? input.month, input) &&
              !l.paidFromPotId,
          );
        return {
          value: g.id,
          label: show ? `${g.name}, ${formatMoney(total)}` : g.name,
        };
      })}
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
        label={input ? "Quand" : "Fréquence"}
        options={frequencyOptions(form.kind)}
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

      {dated && input ? (
        <Select
          id={fieldId("dueDay")}
          label={DAY_LABELS[form.kind] ?? "Prélevé le"}
          options={
            form.dueDay ? DAYS : [{ value: "", label: "Choisir" }, ...DAYS]
          }
          value={form.dueDay}
          errorText={errors.dueDay}
          onChange={(e) => update({ dueDay: e.target.value })}
        />
      ) : dated ? (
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

  const period = (
    <>
      {" "}
      {form.frequency !== "once" ? (
        <div className="flex flex-col">
          <Select
            label={input ? "Début" : "À partir de"}
            options={months}
            value={form.startMonth}
            onChange={(event) =>
              update({ startMonth: event.target.value as MonthKey })
            }
          />
          <Select
            id={fieldId("endMonth")}
            label={input ? "Fin" : "Jusqu’à"}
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
    </>
  );
  if (input && today) {
    const showTray = hosted || !lineId || dirty;
    const potField =
      form.kind === "savings" ? (
        <>
          <Select
            id={fieldId("potId")}
            label="Dans la poche"
            value={form.potId ?? ""}
            options={[
              ...(form.potId ? [] : [{ value: "", label: "Choisir" }]),
              ...usablePots.map((p) => ({ value: p.id, label: p.name })),
            ]}
            errorText={errors.potId}
            onChange={(event) => update({ potId: event.target.value || null })}
          />
          {usablePots.length === 0 ? (
            <Button variant="text" href="/accounts">
              Créer une poche dans Comptes
            </Button>
          ) : null}
        </>
      ) : null;
    const setAmount = (
      amount: number | null,
      amountError: string | null = null,
    ) => update({ amount, amountError });
    return (
      <div className={styles.editor} data-hosted={hosted || undefined}>
        {hosted ? null : (
          <EditorHeader
            title={title ?? "Nouvelle ligne"}
            menu={menu}
            close={close}
          />
        )}
        <form
          ref={formRef}
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented) {
              event.preventDefault();
              leaveByEscape();
            }
          }}
        >
          <FormError message={formError} onRetry={() => void save(false)} />
          {invalid.region}
          <fieldset disabled={saving} className="min-w-0">
            <EditorAmount
              id={fieldId("amount")}
              label="Montant"
              value={form.amount}
              step={Boolean(lineId)}
              allowZero={recurring}
              errorText={errors.amount}
              onValueChange={setAmount}
            />
            <LinePreview
              input={input}
              today={today}
              current={current}
              form={form}
              accounts={accounts}
              preview={preview}
              isNew={!lineId}
              apply={(value) => {
                setAmount(value);
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLButtonElement>(
                      `[form="${formId}"][type="submit"]`,
                    )
                    ?.focus(),
                );
              }}
              disabled={saving}
            />
            <div className={styles.fields}>
              {!lineId ? nameField : null}
              {scheduleFields}
              {dated ? (
                <Select
                  label="Noté"
                  value={form.automatic ? "auto" : "manual"}
                  options={[
                    { value: "auto", label: "Tout seul, le jour prévu" },
                    { value: "manual", label: "Quand je valide" },
                  ]}
                  onChange={(e) =>
                    update({ automatic: e.target.value === "auto" })
                  }
                />
              ) : null}
              {potField ?? groupField}
            </div>
            <EditorMore open={moreOptions} setOpen={setMoreOptions}>
              <div className={styles.fields}>
                {lineId ? nameField : null}
                {potField ? groupField : null}
                {payingAccounts.length > 0 ? (
                  <Select
                    label="Compte"
                    options={[
                      { value: "", label: "Compte par défaut" },
                      ...payingAccounts.map((a) => ({
                        value: a.id,
                        label: a.name,
                      })),
                    ]}
                    value={form.defaultAccountId ?? ""}
                    onChange={(e) =>
                      update({ defaultAccountId: e.target.value || null })
                    }
                  />
                ) : null}
                {period}
                {form.kind === "bill" ? (
                  <>
                    <Select
                      label="Abonnement"
                      value={form.subscription ? "yes" : "no"}
                      options={[
                        { value: "no", label: "Non" },
                        { value: "yes", label: "Oui" },
                      ]}
                      onChange={(e) =>
                        update({ subscription: e.target.value === "yes" })
                      }
                    />
                    {setup ? null : (
                      <Button
                        flush="start"
                        variant="text"
                        href="/subscriptions"
                        disabled={saving}
                      >
                        Voir tous les abonnements
                      </Button>
                    )}
                    <Select
                      label="Payée par"
                      value={form.paidFromPotId ?? ""}
                      options={[
                        { value: "", label: "Le compte" },
                        ...usablePots.map((p) => ({
                          value: p.id,
                          label: `La poche ${p.name}`,
                        })),
                      ]}
                      onChange={(e) =>
                        update({ paidFromPotId: e.target.value || null })
                      }
                    />
                  </>
                ) : null}
                {form.kind === "spending" ? (
                  <Select
                    label="Reporter le reste"
                    value={form.rollover ? "yes" : "no"}
                    options={[
                      { value: "no", label: "Non" },
                      { value: "yes", label: "Oui" },
                    ]}
                    onChange={(e) =>
                      update({ rollover: e.target.value === "yes" })
                    }
                  />
                ) : null}
                <Select
                  label="Genre"
                  options={Object.entries(LINE_KIND_LABELS).map(
                    ([value, label]) => ({ value, label }),
                  )}
                  value={form.kind}
                  onChange={(e) => setKind(e.target.value as LineKind)}
                />
              </div>
            </EditorMore>
          </fieldset>
        </form>
        {children}
        <div className="h-6 shrink-0" />
        {showTray ? (
          <EditorTray
            formId={formId}
            current={current}
            month={preview?.displayMonth ?? input.month}
            displayPocket={preview?.displayPocket}
            pocket={preview?.pocket ?? null}
            onPreview={onPreview}
            saving={saving}
            add={!lineId}
            disabled={form.amount === null}
            margin={!setup}
            setOnly={scoped ? setOnly : undefined}
            only={skip || only}
            zero={skip}
            cancel={lineId && !hosted ? discardChanges : close}
            again={saveAndAdd && !lineId ? () => void save(true) : undefined}
          />
        ) : null}
        <DiscardDialog
          open={confirmLeave !== null}
          onContinue={() => setConfirmLeave(null)}
          onDiscard={() => {
            const leave = confirmLeave;
            setConfirmLeave(null);
            discardChanges();
            if (leave === "escape" && onEscape) onEscape();
            else onClose();
          }}
        />
      </div>
    );
  }
  return (
    <div className="flex min-h-full flex-col">
      {title !== undefined ? (
        <div className="flex items-center gap-1 pb-2">
          <IconButton icon="close" label="Fermer" onClick={close} />
          <h2 className="min-w-0 flex-1 truncate text-title-large text-on-surface max-compact-small:wrap-break-word max-compact-small:whitespace-normal max-narrow:text-title-medium">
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
              flush="start"
              variant="text"
              href="/subscriptions"
              // A way out of the form like any link: with changes the
              // app-wide guard asks first. Mid-save it does nothing, so the
              // save lands on Plan.
              disabled={saving}
              className="-mt-2 self-start"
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
          flush="start"
          variant="text"
          icon={moreOptions ? "expand_less" : "expand_more"}
          aria-expanded={moreOptions}
          aria-controls={`${uid}-more`}
          className="self-start"
          onClick={() => setMoreOptions((open) => !open)}
        >
          Plus d’options
        </Button>

        <div
          id={`${uid}-more`}
          className={cx("flex flex-col gap-2", !moreOptions && "hidden")}
        >
          {period}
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
            loading={saving && lastAgain}
            onClick={() => void save(true)}
          >
            Enregistrer et ajouter
          </Button>
        ) : null}
        <Button type="submit" form={formId} loading={saving && !lastAgain}>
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
