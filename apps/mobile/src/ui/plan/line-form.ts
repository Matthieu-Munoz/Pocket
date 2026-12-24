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
  parseMonthKey,
  savingsLinePrefill,
} from "@pocket/shared";
import { CHOOSE_GROUP } from "./copy";

export type LineForm = {
  name: string;
  kind: LineKind;
  /** _Sans date fixe_: one purchase, on any day (`isUndated`). */
  undated: boolean;
  /** The stored line holds the flag: turning it off is then sent. */
  wasUndated?: boolean;
  groupId: string;
  amount: Cents | null;
  /** The amount field's own message (unreadable text), if any. */
  amountError: string | null;
  frequency: Frequency;
  /** Weekly: the ISO day, 1 Monday … 7 Sunday, or null (_Pas de jour fixe_). */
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
  defaultAccountId: string | null;
  potId: string | null;
  paidFromPotId: string | null;
  /** Kept as stored; not edited in the form. */
  loanAccountId: string | null;
  instalmentTotal: Cents | null;
  instalmentCount: number | null;
  /** The line's own icon, or null for its group's (D14.6, `lineIcon`). */
  icon: string | null;
  /** What the chosen kind can't hold, for coming back to it (`formWithType`). */
  kept?: KeptByKind;
};

export type LineField =
  | "name"
  | "amount"
  | "frequency"
  /** A weekly line's _Jour_. */
  | "weekDay"
  | "anchorMonth"
  | "dueDay"
  | "endMonth"
  | "potId"
  | "groupId";

export type LineErrors = Partial<Record<LineField, string>>;

// zod 4's input type, read from the schema: @pocket/mobile doesn't depend on zod.
export type LineBody = (typeof lineCreateSchema)["_zod"]["input"];

export function emptyLineForm({
  groupId,
  kind,
  subscription = false,
  startMonth,
  defaultAccountId = null,
}: {
  groupId: string;
  kind: LineKind;
  /** _Abonnement_ on from the start (`startingKind`). */
  subscription?: boolean;
  startMonth: MonthKey;
  defaultAccountId?: string | null;
}): LineForm {
  const [, m] = parseMonthKey(startMonth);
  return {
    name: "",
    kind,
    undated: false,
    groupId,
    amount: null,
    amountError: null,
    frequency: "monthly",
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
    defaultAccountId,
    potId: null,
    paidFromPotId: null,
    loanAccountId: null,
    instalmentTotal: null,
    instalmentCount: null,
    icon: null,
  };
}

export function lineFormFromLine(line: Line): LineForm {
  const anchor = line.anchorMonth ?? line.startMonth;
  const [, anchorMonthNumber] = parseMonthKey(anchor);
  return {
    name: line.name,
    kind: line.kind,
    undated: isUndated(line),
    ...(line.undated && { wasUndated: true }),
    groupId: line.groupId,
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
    defaultAccountId: line.defaultAccountId,
    potId: line.potId,
    paidFromPotId: line.paidFromPotId,
    loanAccountId: line.loanAccountId,
    instalmentTotal: line.instalmentTotal,
    instalmentCount: line.instalmentCount,
    icon: line.icon ?? null,
  };
}

const EVERY: Partial<Record<Frequency, number>> = {
  every2: 2,
  every3: 3,
  every6: 6,
};

/**
 * _Dupliquer_: a new line filled from this one, from `from` on. Its rhythm is
 * kept; an end already past isn't, nor the loan or the purchase it pays,
 * which have one line.
 */
export function duplicateLineForm(line: Line, from: MonthKey): LineForm {
  const form = lineFormFromLine(line);
  const every = EVERY[line.frequency] ?? 0;
  let firstMonth = form.firstMonth;
  while (every > 0 && firstMonth < from)
    firstMonth = addMonths(firstMonth, every);
  return {
    ...form,
    wasUndated: false,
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
    name: form.name,
    kind: form.kind,
    amount: form.amount as Cents,
    frequency: form.frequency,
    // A day only on a weekly line (the API refuses it on any other).
    weekDay: form.frequency === "weekly" ? form.weekDay : null,
    anchorMonth,
    dueDay: dated ? (readDay(form.dueDay) as number) : null,
    startMonth: once ? form.onceMonth : form.startMonth,
    endMonth: once ? null : form.endMonth,
    automatic: dated ? form.automatic : false,
    subscription: form.kind === "bill" ? form.subscription : false,
    rollover: form.kind === "spending" ? form.rollover : false,
    defaultAccountId: (form.defaultAccountId as Id | null) ?? null,
    potId: form.kind === "savings" ? ((form.potId as Id | null) ?? null) : null,
    paidFromPotId:
      form.kind === "bill" ? ((form.paidFromPotId as Id | null) ?? null) : null,
    loanAccountId: (form.loanAccountId as Id | null) ?? null,
    instalmentTotal: form.instalmentTotal,
    instalmentCount: form.instalmentCount,
    icon: form.icon,
    ...(form.undated
      ? { undated: true }
      : form.wasUndated && { undated: false }),
  };
}

/** Which of the editor's two field orders (plan.md § Line editor, audit P11). */
export type LineFieldOrder = "existing" | "new";

/**
 * The fields in the order the form shows them, so the first one to fix is
 * the first on screen: an existing line opens on _Montant_ and _Fréquence_
 * (with _Jour_, _Mois_ and the day), then _Nom_, _Genre_, _Groupe_; a new
 * line keeps _Nom_, _Genre_, _Groupe_ first. Then the kind's own fields and
 * _Plus d’options_.
 */
export const LINE_FIELD_ORDER: Record<LineFieldOrder, readonly LineField[]> = {
  existing: [
    "amount",
    "frequency",
    "weekDay",
    "anchorMonth",
    "dueDay",
    "name",
    "groupId",
    "potId",
    "endMonth",
  ],
  new: [
    "name",
    "groupId",
    "amount",
    "frequency",
    "weekDay",
    "anchorMonth",
    "dueDay",
    "potId",
    "endMonth",
  ],
};

export type LineValidation =
  | { ok: true; body: LineBody }
  | { ok: false; errors: LineErrors; first: LineField };

/**
 * Every field checked at once (on submit), first message per field; `first`
 * in the form's `order`.
 */
export function validateLineForm(
  form: LineForm,
  order: LineFieldOrder = "new",
): LineValidation {
  const fields = LINE_FIELD_ORDER[order];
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
  // A purchase tested from Home comes with no group (purchase-prefill.ts).
  if (form.groupId === "") errors.groupId = CHOOSE_GROUP;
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
    } as unknown as Parameters<typeof checkLineRules>[1],
  );
  for (const issue of issues) {
    const field = issue.path?.[0] as LineField;
    if (
      fields.includes(field) &&
      errors[field] === undefined &&
      issue.message
    ) {
      errors[field] = issue.message;
    }
  }
  const first = fields.find((f) => errors[f] !== undefined);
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
const LOAN_END_MONTHS = 30 * 12;

/**
 * A loan's _Jusqu’à_ month (setup step 2, Comptes' _Ajouter un prêt_): from
 * this month to 30 years ahead.
 */
export function loanEndMonthOptions(
  current: MonthKey,
): { value: MonthKey; label: string }[] {
  return monthOptions(current, 0, LOAN_END_MONTHS);
}

/** The chosen pot supplies the savings group and name. The owner chooses the amount. */
export function potLineForm(
  data: Parameters<typeof savingsLinePrefill>[0],
  pot: string,
  startMonth: MonthKey,
  defaultAccountId: string | null,
): LineForm | null {
  const values = savingsLinePrefill(data, { kind: "savings", pot });
  return values
    ? {
        ...emptyLineForm({ ...values, startMonth, defaultAccountId }),
        ...values,
      }
    : null;
}
