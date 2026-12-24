// The line editor's state and its conversion to the API body (plan.md §
// Fields by kind; patterns.md § Forms and validation). Validation uses the
// shared `lineCreateSchema`, so the messages are the API's, on their field.
import {
  addMonths,
  type Cents,
  capitalize,
  checkLineRules,
  DATED_LINE_KINDS,
  defaultAutomatic,
  type Frequency,
  formatMonth,
  type Id,
  isUndated,
  type KeptByKind,
  type Line,
  type LineKind,
  lineCreateSchema,
  type MonthKey,
  makeMonthKey,
  monthsBetween,
  parseMonthKey,
} from "@pocket/shared";
import type { z } from "zod";

export type LineForm = {
  name: string;
  kind: LineKind;
  groupId: string;
  /** Its own icon (D14.6); null: its group's (`lineIcon`). */
  icon: string | null;
  amount: Cents | null;
  /** The amount field's own message (unreadable text), if any. */
  amountError: string | null;
  frequency: Frequency;
  /**
   * Weekly: the ISO day (1 Monday … 7 Sunday), or null for _Pas de jour
   * fixe_. Cleared when another frequency is chosen (`formWithFrequency`).
   */
  weekDay: number | null;
  /** Yearly: the month of the year, 1–12 (_Mois_). */
  yearMonth: number;
  /** Every N months: the first month (_Premier mois_). */
  firstMonth: MonthKey;
  /** Once: the month (_Mois_). */
  onceMonth: MonthKey;
  /** As typed, 1–31. */
  dueDay: string;
  startMonth: MonthKey;
  endMonth: MonthKey | null;
  automatic: boolean;
  subscription: boolean;
  rollover: boolean;
  /** _Sans date fixe_ (`isUndated`). */
  undated: boolean;
  defaultAccountId: string | null;
  potId: string | null;
  paidFromPotId: string | null;
  /** Kept as stored; not edited in the form. */
  loanAccountId: string | null;
  instalmentTotal: Cents | null;
  instalmentCount: number | null;
  /** What the chosen kind can't hold, for coming back to it (`formWithKind`). */
  kept?: KeptByKind;
};

export type LineField =
  | "name"
  | "amount"
  | "frequency"
  | "weekDay"
  | "anchorMonth"
  | "dueDay"
  | "endMonth"
  | "potId"
  | "groupId";

export type LineErrors = Partial<Record<LineField, string>>;

export type LineBody = z.output<typeof lineCreateSchema>;

export function emptyLineForm({
  groupId,
  kind,
  subscription = false,
  undated = false,
  startMonth,
  defaultAccountId = null,
}: {
  groupId: string;
  kind: LineKind;
  /** _Abonnement_ on from the start (`startingKind`). */
  subscription?: boolean;
  /** _Sans date fixe_: _Une seule fois_ from the start. */
  undated?: boolean;
  startMonth: MonthKey;
  defaultAccountId?: string | null;
}): LineForm {
  const [, m] = parseMonthKey(startMonth);
  return {
    name: "",
    kind,
    groupId,
    icon: null,
    amount: null,
    amountError: null,
    frequency: undated ? "once" : "monthly",
    weekDay: null,
    yearMonth: m,
    firstMonth: startMonth,
    onceMonth: startMonth,
    dueDay: "",
    startMonth,
    endMonth: null,
    automatic: defaultAutomatic(kind),
    subscription,
    rollover: false,
    undated,
    defaultAccountId,
    potId: null,
    paidFromPotId: null,
    loanAccountId: null,
    instalmentTotal: null,
    instalmentCount: null,
  };
}

/**
 * _Fréquence_ changed: the day belongs to weekly only, so leaving weekly
 * clears it (back to weekly reads _Pas de jour fixe_; wave 5d).
 */
export function formWithFrequency(
  form: LineForm,
  frequency: LineForm["frequency"],
): LineForm {
  return {
    ...form,
    frequency,
    weekDay: frequency === "weekly" ? form.weekDay : null,
  };
}

export function lineFormFromLine(line: Line): LineForm {
  const anchor = line.anchorMonth ?? line.startMonth;
  const [, anchorMonthNumber] = parseMonthKey(anchor);
  return {
    name: line.name,
    kind: line.kind,
    groupId: line.groupId,
    icon: line.icon ?? null,
    amount: line.amount,
    amountError: null,
    frequency: line.frequency,
    weekDay: line.weekDay,
    yearMonth: anchorMonthNumber,
    firstMonth: anchor,
    onceMonth: anchor,
    dueDay: line.dueDay === null ? "" : String(line.dueDay),
    startMonth: line.startMonth,
    endMonth: line.endMonth,
    automatic: line.automatic,
    subscription: line.subscription,
    rollover: line.rollover,
    undated: isUndated(line),
    defaultAccountId: line.defaultAccountId,
    potId: line.potId,
    paidFromPotId: line.paidFromPotId,
    loanAccountId: line.loanAccountId,
    instalmentTotal: line.instalmentTotal,
    instalmentCount: line.instalmentCount,
  };
}

/** The months between two occurrences, for the frequencies with a first month. */
const EVERY: Partial<Record<Frequency, number>> = {
  every2: 2,
  every3: 3,
  every6: 6,
};

/**
 * _Dupliquer_: a new line's form filled from `line`, from the month `from`
 * on. The rhythm stays (every 3 months falls on the same months); an end
 * already past goes. A copy is no payment of the same loan or the same
 * purchase: both would count twice.
 */
export function duplicateLineForm(line: Line, from: MonthKey): LineForm {
  const form = lineFormFromLine(line);
  const every = EVERY[line.frequency] ?? 0;
  let firstMonth = form.firstMonth;
  while (every > 0 && firstMonth < from) {
    firstMonth = addMonths(firstMonth, every);
  }
  return {
    ...form,
    startMonth: from,
    firstMonth: every > 0 ? firstMonth : from,
    onceMonth: form.onceMonth < from ? from : form.onceMonth,
    endMonth: form.endMonth && form.endMonth >= from ? form.endMonth : null,
    loanAccountId: null,
    instalmentTotal: null,
    instalmentCount: null,
  };
}

/** The first month from `start` on that is the given month of the year. */
export function yearlyAnchor(start: MonthKey, monthOfYear: number): MonthKey {
  const [year, month] = parseMonthKey(start);
  return makeMonthKey(monthOfYear >= month ? year : year + 1, monthOfYear);
}

/** Day field text → a day, or NaN when it isn't a whole number. */
function readDay(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/** The API body for the form; fields the kind doesn't use are cleared. */
export function lineBody(form: LineForm): LineBody {
  const dated = DATED_LINE_KINDS.includes(form.kind);
  const once = form.frequency === "once";
  let anchorMonth: MonthKey | null = null;
  if (form.frequency === "yearly")
    anchorMonth = yearlyAnchor(form.startMonth, form.yearMonth);
  else if (
    form.frequency === "every2" ||
    form.frequency === "every3" ||
    form.frequency === "every6"
  )
    anchorMonth = form.firstMonth;
  else if (once) anchorMonth = form.onceMonth;
  return {
    groupId: form.groupId as Id,
    icon: form.icon,
    name: form.name,
    kind: form.kind,
    amount: form.amount as Cents,
    frequency: form.frequency,
    // Only a weekly line has a day (the API refuses one elsewhere).
    weekDay: form.frequency === "weekly" ? form.weekDay : null,
    anchorMonth,
    dueDay: dated ? (readDay(form.dueDay) as number) : null,
    startMonth: once ? form.onceMonth : form.startMonth,
    endMonth: once ? null : form.endMonth,
    automatic: dated ? form.automatic : false,
    subscription: form.kind === "bill" ? form.subscription : false,
    rollover: form.kind === "spending" ? form.rollover : false,
    undated: form.kind === "spending" && form.undated,
    defaultAccountId: (form.defaultAccountId as Id | null) ?? null,
    potId: form.kind === "savings" ? ((form.potId as Id | null) ?? null) : null,
    paidFromPotId:
      form.kind === "bill" ? ((form.paidFromPotId as Id | null) ?? null) : null,
    loanAccountId: (form.loanAccountId as Id | null) ?? null,
    instalmentTotal: form.instalmentTotal,
    instalmentCount: form.instalmentCount,
  };
}

const FIELDS: readonly LineField[] = [
  "name",
  "amount",
  "frequency",
  "weekDay",
  "anchorMonth",
  "dueDay",
  "endMonth",
  "potId",
  "groupId",
];

export type LineValidation =
  | { ok: true; body: LineBody }
  | { ok: false; errors: LineErrors; first: LineField };

/** Every field checked at once (on submit), first message per field. */
export function validateLineForm(form: LineForm): LineValidation {
  const body = lineBody(form);
  const errors: LineErrors = {};
  if (form.amount === null) {
    errors.amount = form.amountError ?? "Indique un montant";
  }
  const day = readDay(form.dueDay);
  if (
    DATED_LINE_KINDS.includes(form.kind) &&
    day !== null &&
    Number.isNaN(day)
  ) {
    errors.dueDay = "Choisis un jour entre 1 et 31";
  }
  const issues: { path?: PropertyKey[]; message?: string }[] = [];
  const parsed = lineCreateSchema.safeParse(body);
  if (!parsed.success) issues.push(...parsed.error.issues);
  // zod skips the cross-field rules while a field fails; run them anyway so
  // every message shows on the first submit.
  checkLineRules(
    body as Parameters<typeof checkLineRules>[0],
    {
      addIssue: (issue: { path?: PropertyKey[]; message?: string }) => {
        issues.push(issue);
      },
    } as unknown as z.RefinementCtx,
  );
  for (const issue of issues) {
    const field = issue.path?.[0] as LineField;
    if (
      FIELDS.includes(field) &&
      errors[field] === undefined &&
      issue.message
    ) {
      errors[field] = issue.message;
    }
  }
  const first = FIELDS.find((f) => errors[f] !== undefined);
  if (first) return { ok: false, errors, first };
  return { ok: true, body };
}

/** Whether any value differs from the starting one (patterns § Leaving unsaved changes). */
export function formChanged(start: LineForm, now: LineForm): boolean {
  return JSON.stringify(lineBody(start)) !== JSON.stringify(lineBody(now));
}

/** Month picker options: _Décembre 2026_ from `before` months back to `after` ahead. */
export function monthOptions(
  around: MonthKey,
  before: number,
  after: number,
): { value: MonthKey; label: string }[] {
  const options: { value: MonthKey; label: string }[] = [];
  for (let i = -before; i <= after; i++) {
    const value = addMonths(around, i);
    options.push({ value, label: capitalize(formatMonth(value, "long")) });
  }
  return options;
}

/** How far a line's months reach: 10 years, 30 for a loan's payment. */
const LINE_MONTHS_AHEAD = 120;

/**
 * The editor's months (_À partir de_, _Jusqu’à_, _Premier mois_, _Mois_): two
 * years back and 10 ahead (a loan's payment: 30), and further when the form
 * already holds a month outside.
 */
export function lineMonthOptions(
  current: MonthKey,
  form: Pick<
    LineForm,
    "startMonth" | "endMonth" | "firstMonth" | "onceMonth" | "loanAccountId"
  >,
): { value: MonthKey; label: string }[] {
  const ahead = form.loanAccountId ? LOAN_END_MONTHS : LINE_MONTHS_AHEAD;
  // Month keys sort as strings: the first and last of the list set the range.
  const sorted = [
    addMonths(current, -24),
    form.startMonth,
    form.endMonth,
    form.firstMonth,
    form.onceMonth,
    addMonths(current, ahead),
  ]
    .filter((m): m is MonthKey => m !== null)
    .sort();
  const first = sorted[0] ?? current;
  const last = sorted[sorted.length - 1] ?? current;
  return monthOptions(
    current,
    monthsBetween(first, current),
    monthsBetween(current, last),
  );
}

/**
 * `monthOptions`, plus each month of `keep` outside the range (a stored value
 * stays selectable), in month order.
 */
export function monthOptionsKeeping(
  around: MonthKey,
  before: number,
  after: number,
  keep: readonly (MonthKey | null)[],
): { value: MonthKey; label: string }[] {
  const options = monthOptions(around, before, after);
  for (const month of keep) {
    if (month !== null && !options.some((o) => o.value === month)) {
      options.push(...monthOptions(month, 0, 0));
    }
  }
  // Month keys sort as strings.
  return options.sort((a, b) =>
    a.value < b.value ? -1 : a.value > b.value ? 1 : 0,
  );
}

/**
 * _Changer pour un mois_'s month picker (plan.md § Month overrides: future
 * and past open months), the same span as the editor's month fields: two
 * years back, three ahead, and the month it opened on.
 */
export function overrideMonthOptions(
  current: MonthKey,
  selected: MonthKey,
): { value: MonthKey; label: string }[] {
  return monthOptionsKeeping(current, 24, 36, [selected]);
}

/**
 * A pot's _Objectif_ month (setup step 3): from this month on, and the stored
 * month even once it has passed (setup resumed later), so saving keeps it.
 */
export function targetMonthOptions(
  current: MonthKey,
  stored: MonthKey | null,
): { value: MonthKey; label: string }[] {
  return monthOptionsKeeping(current, 0, 120, [stored]);
}

/** How far a loan's _Jusqu’à_ reaches: 30 years, a mortgage's length. */
const LOAN_END_MONTHS = 360;

/**
 * A loan's _Jusqu’à_ month (setup step 2, Comptes' _Ajouter un prêt_): from
 * this month to 30 years ahead.
 */
export function loanEndMonthOptions(
  current: MonthKey,
): { value: MonthKey; label: string }[] {
  return monthOptions(current, 0, LOAN_END_MONTHS);
}
