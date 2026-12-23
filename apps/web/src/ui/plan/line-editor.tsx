"use client";

import {
  type AccountWithBalance,
  capitalize,
  DATED_LINE_KINDS,
  FREQUENCIES,
  FREQUENCY_LABELS,
  formatMoney,
  formWithKind,
  type Group,
  groupIconLabel,
  type Id,
  type IsoDate,
  LINE_KIND_LABELS,
  type Line,
  type LineKind,
  liveClose,
  type MonthInput,
  type MonthKey,
  monthName,
  newId,
  type PotWithBalance,
  plannedIn,
  planOverrideAmount,
  WEEK_DAY_OPTIONS,
} from "@pocket/shared";
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { useStoreWriter } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { DialogSelect } from "@/ui/system/dialog-select";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { invalidFields } from "@/ui/system/form-errors";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import type { IconName } from "@/ui/system/icon-names";
import type { MenuSection } from "@/ui/system/menu";
import { Reveal } from "@/ui/system/reveal";
import { Select, type SelectOption } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import { type Creations, NEW_LABELS, pickOrCreate, withNew } from "./creations";
import styles from "./editor.module.css";
import {
  DAYS,
  EditorAmount,
  EditorHeader,
  EditorMore,
  type EditorPreviewProps,
  EditorTray,
} from "./editor-parts";
import { IconPicker } from "./icon-picker";
import {
  formChanged,
  formWithFrequency,
  type LineErrors,
  type LineField,
  type LineForm,
  lineMonthOptions,
  validateLineForm,
} from "./line-form";
import { LinePreview, previewLine } from "./line-preview";
import { saveLine } from "./plan-writes";

/**
 * _Icône_'s choice that keeps the group's icon (D14.6, D15; 09-content),
 * spoken in the picker with the icon's name: _Celle du groupe, Voiture_.
 */
const ICON_INHERIT = "Celle du groupe";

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

export type LineEditorProps = Omit<EditorPreviewProps, "input" | "today"> & {
  /** The month the editor previews and scopes to (Plan's month). */
  input: MonthInput;
  today: IsoDate;
  prefillAmount?: number;
  /** Editing a stored line; creating when absent. */
  lineId?: Id;
  /**
   * What the stored line is at: another one starts the form again, in
   * place, so what it shows and what is open over it keeps its motion.
   */
  version?: string;
  /** Counts the drafts the host gave up in place, part of `version`. */
  dropped?: number;
  /** The host's _Abandonner les modifications ?_, which outlives the pane. */
  ask?: (leave: () => void) => void;
  initial: LineForm;
  /** The pane's title: the line's name, or _Nouvelle ligne_. */
  title?: string;
  groups: Group[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  current: MonthKey;
  /** Focus _Montant_ when the editor opens (Enter on a row, a new line). */
  autoFocus?: boolean;
  /** _Renommer_: opens on _Nom_, under _Plus d’options_. */
  renaming?: boolean;
  /** What the pickers can make, over the draft; absent: only choose. */
  create?: Creations;
  /** A month's operations, from its column of real spending. */
  operationsHref?: (month: MonthKey) => string;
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
  "amount",
  "name",
  "frequency",
  "weekDay",
  "anchorMonth",
  "dueDay",
  "potId",
  "groupId",
  "endMonth",
];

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
  version,
  dropped,
  ask,
  initial,
  title,
  groups,
  accounts,
  pots,
  current,
  autoFocus = false,
  renaming = false,
  create,
  operationsHref,
  saveAndAdd = false,
  hosted = false,
  setup = false,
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
  const stored = input.lines.find((l) => l.id === lineId);
  const override = input.overrides.find(
    (o) => o.lineId === lineId && o.month === input.month,
  );
  const begin = (): LineForm => ({
    ...initial,
    amount:
      initial.frequency === "monthly" && !initial.instalmentCount && override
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
  });
  const prefilled = (from: LineForm): LineForm =>
    prefillAmount === undefined ? from : { ...from, amount: prefillAmount };
  const [start, setStart] = useState(begin);
  const [form, setForm] = useState(() => prefilled(start));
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
  const [moreOptions, setMoreOptions] = useState(renaming);
  // Null until first opened: the grid isn't drawn for nothing.
  const [iconOpen, setIconOpen] = useState<boolean | null>(null);
  /** What leaving by the editor's own buttons does once _Abandonner_ is pressed. */
  const [confirmLeave, setConfirmLeave] = useState<"close" | "escape" | null>(
    null,
  );
  // A new line's id, chosen once per editor: pressing Enregistrer again after
  // a lost response patches the line the first press stored.
  const [newLineId] = useState(newId);
  const preview = useMemo(
    () =>
      previewLine(
        input,
        !amountChanged && stored ? { ...form, amount: stored.amount } : form,
        lineId ?? newLineId,
        today,
        scoped && (only || skip),
        !scoped,
      ),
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
  // Saved here or changed elsewhere: the form starts again from what is
  // stored. A sync's fields are simply there: `round` draws them anew.
  const [drawn, setDrawn] = useState({ version, round: 0 });
  if (drawn.version !== version) {
    setDrawn({ version, round: drawn.round + (ownChangeNow() ? 0 : 1) });
    const next = begin();
    setStart(next);
    setForm(prefilled(next));
    setOnly(false);
    setErrors({});
    setSubmitted(false);
    setFormError(null);
    setMoreOptions(renaming);
    setIconOpen((was) => (was === null ? null : false));
    setConfirmLeave(null);
  }
  const latest = useRef({ version, dropped });
  useLayoutEffect(() => {
    latest.current = { version, dropped };
  });
  /** What was sent is what is stored, unless the store already said so. */
  const stay = () => {
    if (latest.current.version === version) setStart(form);
  };
  /**
   * A refused save's changes, back on a form a sync started again meanwhile:
   * only the fields the person had changed. False when nothing is left to
   * send: the sync brought the same.
   */
  const putBack = (sent: {
    start: LineForm;
    form: LineForm;
    only: boolean;
  }) => {
    const same = (field: keyof LineForm) =>
      JSON.stringify(sent.form[field]) === JSON.stringify(sent.start[field]);
    const next = {
      ...form,
      ...Object.fromEntries(
        Object.entries(sent.form).filter(([k]) => !same(k as keyof LineForm)),
      ),
    };
    setForm(next);
    setOnly(sent.only);
    setSubmitted(true);
    return formChanged(start, next);
  };

  const dirty = formChanged(start, form);
  // Clean as it starts again or goes: what its host asked about is no more.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another version is another draft
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, version, onDirtyChange]);
  // A save landed under the question: nothing is left to give up.
  if (confirmLeave !== null && !dirty) setConfirmLeave(null);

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
    if (renaming) {
      const name = document.getElementById(fieldId("name"));
      name?.focus();
      if (name instanceof HTMLInputElement) name.select();
    } else if (autoFocus) document.getElementById(fieldId("amount"))?.focus();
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

  /**
   * For what answers later, a picker's new pot or the host's question: the
   * form as it is by then, not as it was when they were asked.
   */
  const now = useRef({ update, discardChanges, putBack });
  useLayoutEffect(() => {
    now.current = { update, discardChanges, putBack };
  });
  const updateNow = (patch: Partial<LineForm>) => now.current.update(patch);

  const dated = DATED_LINE_KINDS.includes(form.kind);
  const usablePots = pots.filter((p) => p.archivedAt === null);
  const payingAccounts = accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );

  const { startMonth, endMonth, firstMonth, onceMonth, loanAccountId } = form;
  const months = useMemo(
    () =>
      lineMonthOptions(current, {
        startMonth,
        endMonth,
        firstMonth,
        onceMonth,
        loanAccountId,
      }),
    [current, startMonth, endMonth, firstMonth, onceMonth, loanAccountId],
  );

  const save = async (again: boolean) => {
    if (saving) return;
    setFormError(null);
    if (lineId && !dirty) return;
    const result = validateLineForm(forSave(form));
    setSubmitted(true);
    if (!result.ok) {
      setErrors(result.errors);
      const fields = invalidFields(FIELD_ORDER, result.errors);
      if (
        fields.some(
          (f) =>
            MORE_FIELDS.includes(f) ||
            Boolean(lineId && f === "name") ||
            (form.kind === "savings" && f === "groupId"),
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
      if (skip && stored && preview) {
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
        stay();
        onSaved(stored, false);
        return;
      }
      const line = await saveLine(writer, {
        scope: scoped ? { month: input.month, only } : undefined,
        lineId: lineId ?? null,
        id: lineId ?? newLineId,
        body,
      });
      stay();
      setOnly(false);
      onSaved(line, again);
    } catch (error) {
      // Given up while it was on its way: nothing to say, nor to send again.
      if (latest.current.dropped !== dropped) return;
      if (
        latest.current.version === version ||
        now.current.putBack({ start, form, only })
      )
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

  const setKind = (kind: LineKind) =>
    update(formWithKind(form, kind, usablePots[0]?.id ?? null));
  const groupField = (
    <Select
      id={fieldId("groupId")}
      label="Groupe"
      options={withNew(
        groups.map((g) => {
          const total = g.id === form.groupId ? preview?.groupTotal : null;
          const show =
            total != null &&
            input.lines.some(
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
        }),
        NEW_LABELS.group,
        create?.group,
      )}
      value={form.groupId}
      errorText={errors.groupId}
      onChange={(event) =>
        pickOrCreate(event.target.value, create?.group, (groupId) =>
          updateNow({ groupId }),
        )
      }
    />
  );

  // A line's own icon (D14.6): _Celle du groupe_ until one is chosen.
  const groupIcon =
    groups.find((g) => g.id === form.groupId)?.icon ?? "more_horiz";
  const iconField = (
    <>
      <DialogSelect
        label="Icône"
        value={form.icon ? groupIconLabel(form.icon) : ICON_INHERIT}
        disabled={saving}
        onOpen={() => setIconOpen(true)}
      />
      {iconOpen === null ? null : (
        <Dialog
          open={iconOpen}
          onClose={() => setIconOpen(false)}
          title="Icône"
          actions={
            <Button variant="text" autoFocus onClick={() => setIconOpen(false)}>
              Annuler
            </Button>
          }
        >
          <IconPicker
            legend={form.name.trim() || "Icône"}
            value={(form.icon as IconName | null) ?? null}
            inherit={{ icon: groupIcon, label: ICON_INHERIT }}
            onInherit={() => {
              update({ icon: null });
              setIconOpen(false);
            }}
            onChange={(icon) => {
              update({ icon });
              setIconOpen(false);
            }}
          />
        </Dialog>
      )}
    </>
  );

  const anchor =
    form.frequency === "monthly" || form.frequency === "weekly"
      ? null
      : form.frequency === "yearly" || form.frequency === "once"
        ? form.frequency
        : "first";
  const scheduleFields = (
    <>
      <Select
        id={fieldId("frequency")}
        label="Quand"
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

      <Reveal show={form.frequency === "weekly"}>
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
      </Reveal>

      {/* One field at a time: its label and its months change in place. */}
      <Reveal show={anchor !== null} swap={anchor ?? undefined}>
        {anchor === "yearly" ? (
          <Select
            id={fieldId("anchorMonth")}
            label="Mois"
            options={MONTH_OF_YEAR_OPTIONS}
            value={String(form.yearMonth)}
            onChange={(event) =>
              update({ yearMonth: Number(event.target.value) })
            }
          />
        ) : anchor === "first" ? (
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
        ) : anchor === "once" ? (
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
      </Reveal>

      <Reveal show={dated}>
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
      </Reveal>
    </>
  );

  const leave = (how: "close" | "escape") => {
    if (how === "escape" && onEscape) onEscape();
    else onClose();
  };
  const leaveOrAsk = (how: "close" | "escape") => {
    if (!dirty) leave(how);
    else if (ask)
      ask(() => {
        now.current.discardChanges();
        leave(how);
      });
    else setConfirmLeave(how);
  };
  const close = () => leaveOrAsk("close");

  const period = (
    <>
      {" "}
      <Reveal show={form.frequency !== "once"}>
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
      </Reveal>
    </>
  );
  const showTray = hosted || !lineId || dirty;
  const potField =
    form.kind === "savings" ? (
      <>
        <Select
          id={fieldId("potId")}
          label="Vers la poche"
          value={form.potId ?? ""}
          options={withNew(
            [
              ...(form.potId ? [] : [{ value: "", label: "Choisir" }]),
              ...usablePots.map((p) => ({ value: p.id, label: p.name })),
            ],
            NEW_LABELS.pot,
            create?.pot,
          )}
          errorText={errors.potId}
          onChange={(event) =>
            pickOrCreate(event.target.value, create?.pot, (potId) =>
              updateNow({ potId: potId || null }),
            )
          }
        />
        {usablePots.length === 0 && !create?.pot ? (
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
            leaveOrAsk("escape");
          }
        }}
      >
        <FormError message={formError} onRetry={() => void save(false)} />
        {invalid.region}
        <fieldset key={drawn.round} disabled={saving} className="min-w-0">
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
            operationsHref={operationsHref}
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
            <Reveal show={dated}>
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
            </Reveal>
            <Reveal show swap={potField ? "pot" : "group"}>
              {potField ?? groupField}
            </Reveal>
          </div>
          <EditorMore open={moreOptions} setOpen={setMoreOptions}>
            <div className={styles.fields}>
              {lineId ? nameField : null}
              <Reveal show={potField !== null}>{groupField}</Reveal>
              {iconField}
              {payingAccounts.length > 0 || create?.account ? (
                <Select
                  label="Compte"
                  options={withNew(
                    [
                      { value: "", label: "Compte par défaut" },
                      ...payingAccounts.map((a) => ({
                        value: a.id,
                        label: a.name,
                      })),
                    ],
                    NEW_LABELS.account,
                    create?.account,
                  )}
                  value={form.defaultAccountId ?? ""}
                  onChange={(e) =>
                    pickOrCreate(e.target.value, create?.account, (id) =>
                      updateNow({ defaultAccountId: id || null }),
                    )
                  }
                />
              ) : null}
              {period}
              <Reveal show={form.kind === "bill"}>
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
                  label="Payé avec une poche"
                  value={form.paidFromPotId ?? ""}
                  options={withNew(
                    [
                      { value: "", label: "Aucune" },
                      ...usablePots.map((p) => ({
                        value: p.id,
                        label: p.name,
                      })),
                    ],
                    NEW_LABELS.pot,
                    create?.pot,
                  )}
                  onChange={(e) =>
                    pickOrCreate(e.target.value, create?.pot, (id) =>
                      updateNow({ paidFromPotId: id || null }),
                    )
                  }
                />
              </Reveal>
              <Reveal show={form.kind === "spending"}>
                <Select
                  label="Reporter le reste au mois suivant"
                  value={form.rollover ? "yes" : "no"}
                  options={[
                    { value: "no", label: "Non" },
                    { value: "yes", label: "Oui" },
                  ]}
                  onChange={(e) =>
                    update({ rollover: e.target.value === "yes" })
                  }
                />
              </Reveal>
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
          const how = confirmLeave ?? "close";
          setConfirmLeave(null);
          discardChanges();
          leave(how);
        }}
      />
    </div>
  );
}
