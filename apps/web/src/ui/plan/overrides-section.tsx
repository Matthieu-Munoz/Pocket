"use client";

import {
  type CalendarContext,
  type Cents,
  capitalize,
  effectiveOverrides,
  formatMonth,
  type Id,
  type IsoDate,
  type Line,
  type LineOverride,
  listCarriedIntoOf,
  type MonthKey,
  type MonthStartRule,
  monthWords,
  OVERRIDE_EXTRA_PLACEHOLDER,
  overrideAmountLabel,
  overrideMonths,
  overrideResult,
  plannedAmount,
  plannedIn,
  SCHEMA_MESSAGES,
  withDe,
} from "@pocket/shared";
import { type ReactNode, useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { tried } from "@/ui/discover/tried";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { MoneyText } from "@/ui/pocket/money-text";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { IconButton } from "@/ui/system/icon-button";
import { MoneyField } from "@/ui/system/money-field";
import { formatMoneyInput } from "@/ui/system/money-field-logic";
import { RowFades } from "@/ui/system/row-fades";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { overrideMonthOptions } from "./line-form";
import { focusAfterRow } from "./list-nav";
import { useLoadedState, useRun } from "./local-data";
import { planContext } from "./plan-view";

/**
 * The sheet's months (audit P16, `overrideMonths`): the past open months,
 * then the current one and the eleven after it; closed months left out. The
 * month the sheet opens on stays a choice.
 */
export function overrideMonthChoices(
  today: IsoDate,
  rules: MonthStartRule[],
  closedMonths: readonly MonthKey[],
  selected: MonthKey,
): MonthKey[] {
  const months = overrideMonths(
    today,
    rules,
    closedMonths.map((month) => ({ month, reopenedAt: null })),
  );
  return months.includes(selected) ? months : [...months, selected].sort();
}

/**
 * The month rules, or calendar months for a caller that has none (Activity's
 * line header): the engine's archived-month check needs them. The accounts
 * come along: a line follows its account's month.
 */
function knownCalendar(
  calendar: CalendarContext,
  month: MonthKey,
): CalendarContext {
  return calendar.rules.length > 0
    ? calendar
    : { ...calendar, rules: [{ fromMonth: month, startDay: 1 }] };
}

/**
 * Keeps the months the line is planned in (`plannedIn`: it occurs there and
 * wasn't archived before): elsewhere the engine plans 0 before it looks at an
 * override, so one there would change nothing. The sheet opens on `selected`
 * when the line is planned in it, else on its next due month among them
 * (Assurance auto from décembre: juillet 2027), else its last one. Null when
 * the line is planned in none of them: there is no sheet to open.
 */
export function dueMonths(
  line: Line,
  months: readonly MonthKey[],
  selected: MonthKey,
  calendar: CalendarContext,
): { months: MonthKey[]; opensOn: MonthKey } | null {
  const known = knownCalendar(calendar, selected);
  const due = months.filter((m) => plannedIn(line, m, known));
  if (due.includes(selected)) return { months: due, opensOn: selected };
  const opensOn = due.find((m) => m > selected) ?? due.at(-1);
  return opensOn ? { months: due, opensOn } : null;
}

/**
 * _Changer pour un mois_'s months for a line: the open months
 * (`overrideMonthChoices`, P16) it is planned in, and the one it opens on;
 * null when it is planned in none (the action isn't offered).
 */
export function overrideSheetMonths(
  line: Line,
  today: IsoDate,
  calendar: CalendarContext,
  closedMonths: readonly MonthKey[],
  selected: MonthKey,
): { months: MonthKey[]; opensOn: MonthKey } | null {
  return dueMonths(
    line,
    overrideMonthChoices(today, calendar.rules, closedMonths, selected),
    selected,
    calendar,
  );
}

/**
 * What the line plans in `month` without an override (a weekly line: its
 * month base). Without the rules (a caller that has none), calendar months.
 */
function usualAmount(
  line: Line,
  month: MonthKey,
  calendar: CalendarContext,
): Cents {
  return plannedAmount(
    line,
    month,
    planContext({
      ...knownCalendar(calendar, month),
      groups: [],
      lines: [line],
      overrides: [],
    }),
  );
}

/**
 * The override sheet's two figures (plan.md § Month overrides): what the
 * month becomes and what it plans before the change, carry included on
 * both sides (`before`: its override and carry; Phase 7, audit question 9).
 * The plan adds the carried amount on top of an override, so the month
 * becomes the typed amount plus `carried`. A weekly line's typed amount is
 * an extra on its month `base`, never below 0.
 */
export function overrideAmounts(
  line: Line,
  typed: Cents | null,
  before: Cents,
  base: Cents,
  carried: Cents = 0 as Cents,
): { amount: Cents; before: Cents } {
  if (typed === null) return { amount: before, before };
  const planned =
    line.frequency === "weekly" ? Math.max(0, base + typed) : typed;
  return { amount: (planned + carried) as Cents, before };
}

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
  today,
  rules,
  leaving = (work) => work(),
  onAmount = (_line, _month, work) => work(),
}: {
  line: Line;
  overrides: LineOverride[];
  month: MonthKey;
  current: MonthKey;
  /** Closed months: their overrides can't change. */
  closedMonths?: readonly MonthKey[];
  /** Today and the month rules: the sheet's months (P16) and its result (P15). */
  today?: IsoDate;
  rules?: MonthStartRule[];
  /** Asks about the open draft first (patterns § Leaving unsaved changes). */
  leaving?: (work: () => void) => void;
  /**
   * The same before a write on this line's month, only if it starts the form
   * open by then again: an _Annuler_ runs once others may be shown.
   */
  onAmount?: (line: Id, month: MonthKey, work: () => void) => void;
}) {
  const snackbar = useSnackbar();
  const run = useRun();
  const state = useLoadedState();
  const calendar = {
    rules: rules ?? [],
    accounts: state?.all("account") ?? [],
  };
  const list = useRef<HTMLElement>(null);
  // The month shown in Plan, unless it is closed or past and not open (P16).
  const opensOn =
    month < current && (closedMonths.includes(month) || !today)
      ? current
      : month;
  const transactions = line.instalmentCount
    ? (state?.all("transaction") ?? [])
    : [];
  const mine = effectiveOverrides(line, {
    ...knownCalendar(calendar, month),
    overrides,
    transactions: [...transactions],
  });
  // What is carried into a month for the line: the plan adds it on top of
  // the planned amount, an override's too.
  const carriedIn = state
    ? (m: MonthKey): Cents =>
        listCarriedIntoOf(state, m)
          .filter((c) => c.lineId === line.id)
          .reduce((sum, c) => sum + c.amount, 0) as Cents
    : undefined;
  // What a month plans for the line now, its override and carry included,
  // which the sheet's _au lieu de_ compares with (audit question 9).
  const plannedIn =
    carriedIn && rules
      ? (m: MonthKey): Cents =>
          (plannedAmount(line, m, {
            ...planContext({
              ...knownCalendar(calendar, m),
              groups: [],
              lines: [line],
              overrides,
            }),
            transactions: [...transactions],
          }) + carriedIn(m)) as Cents
      : undefined;
  // The months the sheet offers (P16), those the line is planned in; none,
  // and _Changer pour un mois_ isn't offered (it would change nothing).
  const sheet =
    today && rules
      ? overrideSheetMonths(line, today, calendar, closedMonths, opensOn)
      : dueMonths(
          line,
          overrideMonthOptions(current, opensOn).map((o) => o.value),
          opensOn,
          calendar,
        );

  /** The sheet, and the month it opens on, kept while it leaves. */
  const [asked, setAsked] = useState({ open: false, month: opensOn });
  // It opens on a month, and can't ask over itself.
  const ask = (m: MonthKey) =>
    leaving(() => setAsked({ open: true, month: m }));
  const closeSheet = () => setAsked((now) => ({ ...now, open: false }));
  /** A month listed that the sheet can change: open, and planned in. */
  const changes = (m: MonthKey) =>
    !closedMonths.includes(m) && dueMonths(line, [m], m, calendar) !== null;

  const put = async (
    m: MonthKey,
    amount: Cents,
    expected: LineOverride | null,
  ) => {
    await run({
      type: "lineOverride.put",
      lineId: line.id,
      month: m,
      body: { amount },
      expected,
      requireOpen: true,
    });
  };

  const remove = async (o: LineOverride) => {
    const focusNext = focusAfterRow(
      list.current?.querySelector<HTMLElement>(
        `[data-month="${o.month}"] > button:last-child`,
      ),
    );
    try {
      await run({
        type: "lineOverride.delete",
        lineId: line.id,
        month: o.month,
        expected: o,
        requireOpen: true,
      });
      focusNext();
      snackbar.show(`Montant ${withDe(monthWords(o.month, current))} retiré`, {
        label: "Annuler",
        onAction: () => {
          onAmount(line.id, o.month, () => {
            void put(o.month, o.amount, null).catch((error) => {
              snackbar.show(apiErrorMessage(error));
            });
          });
        },
      });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    }
  };

  return (
    <section ref={list} data-rows-home="" className="mt-4 flex flex-col gap-1">
      <h3 className="text-title-medium text-on-surface">Montants différents</h3>
      {/* The last one leaves with its list. */}
      <RowFades own scope={line.id} rows="li">
        {mine.length > 0 ? (
          <ul className="flex flex-col">
            {mine.map((o) => (
              <li
                key={o.month}
                data-row=""
                data-month={o.month}
                className="flex min-h-12 items-center gap-2 text-body-large text-on-surface"
              >
                <MonthAmount
                  month={capitalize(monthWords(o.month, current))}
                  onPress={changes(o.month) ? () => ask(o.month) : undefined}
                >
                  <MoneyText
                    cents={o.amount}
                    style="pencil"
                    sign={
                      line.frequency === "weekly" ? "ledger" : "negativeOnly"
                    }
                  />
                </MonthAmount>
                {closedMonths.includes(o.month) ? (
                  <span className="flex min-h-12 min-w-12 items-center justify-end pe-1 text-label-medium text-on-surface-variant">
                    Clôturé
                  </span>
                ) : (
                  <IconButton
                    icon="delete"
                    label="Supprimer"
                    onClick={() =>
                      onAmount(line.id, o.month, () => void remove(o))
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </RowFades>
      {sheet ? (
        <Button
          variant="text"
          icon="edit_calendar"
          className="self-start"
          aria-haspopup="dialog"
          onClick={() => ask(opensOn)}
        >
          Changer pour un mois
        </Button>
      ) : null}
      {sheet || mine.some((o) => changes(o.month)) ? (
        <OverrideDialog
          open={asked.open}
          line={line}
          month={asked.month}
          current={current}
          rules={rules}
          plannedIn={plannedIn}
          carriedIn={plannedIn ? carriedIn : undefined}
          months={
            today && rules
              ? [...new Set([...(sheet?.months ?? []), asked.month])].sort()
              : undefined
          }
          onClose={closeSheet}
          onSave={async (m, amount) => {
            await put(m, amount, mine.find((o) => o.month === m) ?? null);
            if (amount !== 0) tried("month");
            closeSheet();
          }}
        />
      ) : null}
    </section>
  );
}

/** A listed month and its amount: a press opens the sheet on it (PL-53). */
function MonthAmount({
  month,
  onPress,
  children,
}: {
  month: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  const content = (
    <>
      <span className="flex-1">{month}</span>
      {children}
    </>
  );
  const row = "flex min-h-12 min-w-0 flex-1 items-center gap-2 text-start";
  return onPress ? (
    <button
      type="button"
      aria-haspopup="dialog"
      className={`state-layer rounded-small ${row}`}
      onClick={onPress}
    >
      {content}
    </button>
  ) : (
    <div className={row}>{content}</div>
  );
}

type OverrideDialogProps = {
  open: boolean;
  line: Line;
  month: MonthKey;
  current: MonthKey;
  /** The month rules: a weekly line's month base in the result (P15). */
  rules?: MonthStartRule[];
  /** What a month plans for the line before the change, carry included (audit question 9); else its usual amount. */
  plannedIn?: (month: MonthKey) => Cents;
  /** What is carried into a month for the line, on top of any override (the month becomes the typed amount plus it); else none. */
  carriedIn?: (month: MonthKey) => Cents;
  /** The months offered (P16); by default two years back and three ahead. */
  months?: readonly MonthKey[];
  /** _Changer pour ce mois seulement_: the month shown, not a choice. */
  fixed?: boolean;
  onClose: () => void;
  onSave: (month: MonthKey, amount: Cents) => Promise<void>;
};

/**
 * The month override sheet (plan.md § Month overrides): _Changer pour un
 * mois_ in Plan, the month a choice; from anywhere else (Activity filtered by
 * a line) _Changer pour ce mois seulement_, the month fixed (`fixed`). It
 * ends with the result in a strip pinned above its buttons (audit P15):
 * _Loyer : 820 € en janvier 2027 au lieu de 780 €_. Its fields start empty
 * each time it opens.
 */
export function OverrideDialog(props: OverrideDialogProps) {
  const [opened, setOpened] = useState({ open: props.open, count: 0 });
  if (props.open !== opened.open) {
    setOpened({
      open: props.open,
      count: props.open ? opened.count + 1 : opened.count,
    });
  }
  return <OverrideSheet key={opened.count} {...props} />;
}

function OverrideSheet({
  open,
  line,
  month,
  current,
  rules = [],
  months,
  fixed = false,
  plannedIn,
  carriedIn,
  onClose,
  onSave,
}: OverrideDialogProps) {
  const weekly = line.frequency === "weekly";
  // The dialog is also Activity's, outside Plan: it reads the accounts itself.
  const calendar = {
    rules,
    accounts: useLoadedState()?.all("account") ?? [],
  };
  const uid = useId();
  const formId = `${uid}-form`;
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const pool = months
    ? months.map((value) => ({
        value,
        label: capitalize(formatMonth(value, "long")),
      }))
    : overrideMonthOptions(current, month);
  // From Plan, only the months the line falls in, opening on the next one
  // (an override elsewhere changes nothing); fixed, the month as given.
  // A line planned in none of them gets no sheet from Plan; kept to `month`.
  const offered = fixed
    ? { months: pool.map((o) => o.value), opensOn: month }
    : (dueMonths(
        line,
        pool.map((o) => o.value),
        month,
        calendar,
      ) ?? { months: [month], opensOn: month });
  const start = offered.opensOn;
  const [m, setM] = useState<MonthKey>(start);
  const [amount, setAmount] = useState<Cents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const options = pool.filter((o) => offered.months.includes(o.value));
  const dirty = m !== start || amount !== null;
  const close = () => (dirty ? setConfirmLeave(true) : onClose());
  useLeaveGuard(open && dirty && !saving);
  useDialogGuard(formRef, open && dirty && !saving, () =>
    setConfirmLeave(true),
  );

  // What the month becomes against what it plans before the change (P15;
  // carry included on both sides, audit question 9).
  const base = usualAmount(line, m, calendar);
  const figures = overrideAmounts(
    line,
    amount,
    plannedIn?.(m) ?? base,
    base,
    carriedIn?.(m),
  );
  const result = overrideResult({
    name: line.name,
    month: m,
    amount: figures.amount,
    usual: figures.before,
    current,
  });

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
    <Dialog
      open={open}
      onClose={onClose}
      title={fixed ? "Changer pour ce mois seulement" : "Changer pour un mois"}
      form
      footer={<ResultStrip sentence={result} kind="planned" />}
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
      {open ? (
        <form
          ref={formRef}
          id={formId}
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
              weekly
                ? OVERRIDE_EXTRA_PLACEHOLDER
                : formatMoneyInput(line.amount)
            }
            errorText={error}
            onValueChange={(cents, message) => {
              setAmount(cents);
              setParseError(message);
              if (cents !== null) setError(null);
            }}
          />
          <DiscardDialog
            open={confirmLeave}
            onContinue={() => setConfirmLeave(false)}
            onDiscard={() => {
              setConfirmLeave(false);
              onClose();
            }}
          />
        </form>
      ) : null}
    </Dialog>
  );
}
