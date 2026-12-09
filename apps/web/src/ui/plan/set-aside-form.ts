// _Provision_ as pure data (plan.md § Set-aside (provision)): the dialog's
// state, the proposed amount and its catch-up (`setAsideProposal`), the
// _Pocket crée :_ summary (`setAsideSummary`) and the `POST lines/set-aside`
// body. Messages are the shared schemas'.
import {
  type Account,
  addMonths,
  type Cents,
  formatMoney,
  type Group,
  type Id,
  type Line,
  type MonthKey,
  mayHaveLanded,
  monthsBetween,
  type Pot,
  SCHEMA_MESSAGES,
  type SetAsideRequest,
  setAsideCatchUpText,
  setAsideProposal,
  setAsideRequestSchema,
  setAsideSummary,
} from "@pocket/shared";
import { kindForGroup } from "./group-style";
import { monthOptionsKeeping } from "./line-form";

export type SetAsideFrequency = SetAsideRequest["frequency"];

export const SET_ASIDE_FREQUENCIES: readonly SetAsideFrequency[] = [
  "every2",
  "every3",
  "every6",
  "yearly",
];

/** Months between two bills. */
const CYCLE: Record<SetAsideFrequency, number> = {
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

const later = (a: MonthKey, b: MonthKey): MonthKey => (a > b ? a : b);

export type SetAsideForm = {
  /** The budget month the dialog opened in. */
  current: MonthKey;
  billName: string;
  billAmount: Cents | null;
  billAmountError: string | null;
  frequency: SetAsideFrequency;
  /** _Mois_: the bill's next occurrence. */
  billMonth: MonthKey;
  /**
   * The first month _Mois_ offers: this month for a new bill; the next one
   * for a bill's own line, which keeps this month's occurrence (archived
   * lines still plan the month they're archived in).
   */
  firstBillMonth: MonthKey;
  /** The last month _Mois_ offers: the bill's own line's end month, if any. */
  lastBillMonth: MonthKey | null;
  billDueDay: string;
  billGroupId: string;
  /** The account the bill and the savings transfer leave from. */
  accountId: string | null;
  /** A pot's id, or `new` (_Nouvelle poche dans …_ of `newPotAccountId`). */
  pot: string;
  newPotAccountId: string | null;
  savingsGroupId: string;
  /** _À mettre de côté_ (per month). */
  monthly: Cents | null;
  /** Typed by the owner: the bill's changes no longer propose another. */
  monthlyTyped: boolean;
  /**
   * _depuis_: by default, exactly one cycle before the bill (never before
   * this month), following _Mois_ until the owner picks one.
   */
  fromMonth: MonthKey;
  fromMonthPicked: boolean;
  /** The bill's own line (_Mettre de côté chaque mois_): archived with the set-aside. */
  replacesLineId: Id | null;
};

export type SetAsideField =
  | "billName"
  | "billAmount"
  | "billDueDay"
  | "billGroupId"
  | "pot"
  | "monthly";

export type SetAsideErrors = Partial<Record<SetAsideField, string>>;

/** The field order, for focus on an invalid submit. */
export const SET_ASIDE_FIELDS: readonly SetAsideField[] = [
  "billName",
  "billAmount",
  "billDueDay",
  "billGroupId",
  "pot",
  "monthly",
];

export type SetAsideContext = {
  current: MonthKey;
  groups: readonly Group[];
  accounts: readonly Account[];
  pots: readonly Pot[];
  defaultAccountId: string | null;
};

export const NEW_POT = "new";

const liveSavingsAccounts = (accounts: readonly Account[]) =>
  accounts.filter((a) => a.kind === "savings" && a.archivedAt === null);

function savingsGroup(groups: readonly Group[]): Group | undefined {
  const live = groups.filter((g) => g.archivedAt === null);
  return live.find((g) => kindForGroup(g) === "savings");
}

export function emptySetAsideForm(ctx: SetAsideContext): SetAsideForm {
  return {
    current: ctx.current,
    billName: "",
    billAmount: null,
    billAmountError: null,
    frequency: "yearly",
    // A full cycle ahead (yearly: 12 payments, no catch-up) until the owner
    // picks the bill's month.
    billMonth: addMonths(ctx.current, 11),
    firstBillMonth: ctx.current,
    lastBillMonth: null,
    billDueDay: "",
    billGroupId: "",
    accountId: ctx.defaultAccountId,
    pot: NEW_POT,
    newPotAccountId: liveSavingsAccounts(ctx.accounts)[0]?.id ?? null,
    savingsGroupId: savingsGroup(ctx.groups)?.id ?? "",
    monthly: null,
    monthlyTyped: false,
    fromMonth: ctx.current,
    fromMonthPicked: false,
    replacesLineId: null,
  };
}

/**
 * _depuis_ by default: one cycle before the bill, so the savings make
 * exactly one cycle's payments (twelve for a yearly bill, 350,04 € for 350 €)
 * and the new bill's first occurrence is `billMonth`; this month when the
 * bill comes sooner (the catch-up).
 */
function defaultFromMonth(form: SetAsideForm): MonthKey {
  return later(
    form.current,
    addMonths(form.billMonth, 1 - CYCLE[form.frequency]),
  );
}

/** The cycle's proposal, or null while the bill is incomplete. */
function proposal(form: SetAsideForm) {
  if (form.billAmount === null) return null;
  return setAsideProposal(
    form.billAmount,
    form.frequency,
    form.billMonth,
    form.fromMonth,
  );
}

/**
 * A bill field changed (or `fromMonth`): the proposed amount follows the
 * cycle until the owner types one; _depuis_ follows _Mois_ and _Fréquence_
 * until the owner picks one.
 */
export function setSetAsideBill(
  form: SetAsideForm,
  patch: Partial<
    Pick<
      SetAsideForm,
      "billAmount" | "billAmountError" | "frequency" | "billMonth" | "fromMonth"
    >
  >,
): SetAsideForm {
  const next = { ...form, ...patch };
  if (patch.fromMonth !== undefined) next.fromMonthPicked = true;
  else if (
    !next.fromMonthPicked &&
    (patch.billMonth !== undefined || patch.frequency !== undefined)
  ) {
    next.fromMonth = defaultFromMonth(next);
  }
  if (next.monthlyTyped) return next;
  return { ...next, monthly: proposal(next)?.cycle ?? null };
}

const setAsideFrequencyOf = (line: Line): SetAsideFrequency | null =>
  (SET_ASIDE_FREQUENCIES as readonly string[]).includes(line.frequency)
    ? (line.frequency as SetAsideFrequency)
    : null;

/**
 * The bill's next occurrence after `current`, from its start; null when it
 * ends before. Never `current` itself: the bill's own line is archived with
 * the set-aside and still plans the month it's archived in, so this month's
 * occurrence (paid or still due) stays its; the set-aside's bill would count
 * it a second time.
 */
function nextOccurrence(
  line: Line,
  cycle: number,
  current: MonthKey,
): MonthKey | null {
  const anchor = line.anchorMonth ?? line.startMonth;
  const from = later(addMonths(current, 1), line.startMonth);
  const behind = monthsBetween(anchor, from);
  const next =
    behind > 0 ? addMonths(anchor, Math.ceil(behind / cycle) * cycle) : anchor;
  return line.endMonth !== null && next > line.endMonth ? null : next;
}

/**
 * Whether a line's editor offers _Mettre de côté chaque mois_ (plan.md §
 * Set-aside): a live non-monthly bill not yet paid from a pot, with an
 * occurrence left after this month.
 */
export function offersSetAside(line: Line, current: MonthKey): boolean {
  const frequency = setAsideFrequencyOf(line);
  return (
    frequency !== null &&
    line.kind === "bill" &&
    line.archivedAt === null &&
    line.paidFromPotId === null &&
    line.instalmentCount === null &&
    nextOccurrence(line, CYCLE[frequency], current) !== null
  );
}

/** A yearly (or every 2, 3, 6 months) bill's _Mettre de côté chaque mois_. */
export function setAsideFromBill(
  line: Line,
  ctx: SetAsideContext,
): SetAsideForm {
  const frequency = setAsideFrequencyOf(line) ?? "yearly";
  const cycle = CYCLE[frequency];
  // Not offered without an occurrence left (`offersSetAside`): a cycle on,
  // never past the line's end.
  const fallback = addMonths(ctx.current, cycle);
  const billMonth =
    nextOccurrence(line, cycle, ctx.current) ??
    (line.endMonth !== null && line.endMonth < fallback
      ? line.endMonth
      : fallback);
  return setSetAsideBill(
    {
      ...emptySetAsideForm(ctx),
      billName: line.name,
      billDueDay: line.dueDay === null ? "" : String(line.dueDay),
      billGroupId: line.groupId,
      accountId: line.defaultAccountId ?? ctx.defaultAccountId,
      firstBillMonth: addMonths(ctx.current, 1),
      lastBillMonth: line.endMonth,
      replacesLineId: line.id,
    },
    { billAmount: line.amount, frequency, billMonth },
  );
}

/**
 * _Mois_: two years from the first month it offers (and the month it
 * holds), never past the bill's end.
 */
export function billMonthOptions(
  form: SetAsideForm,
): { value: MonthKey; label: string }[] {
  const { lastBillMonth: last } = form;
  return monthOptionsKeeping(form.firstBillMonth, 0, 24, [
    form.billMonth,
  ]).filter((o) => last === null || o.value <= last);
}

/** _depuis_: a year either side of this month, and the month it holds. */
export function fromMonthOptions(
  form: SetAsideForm,
): { value: MonthKey; label: string }[] {
  return monthOptionsKeeping(form.current, 12, 12, [form.fromMonth]);
}

/** _Provision assurance auto_: the new pot (and its savings line) after the bill. */
export function newPotName(billName: string): string {
  const name = billName.trim();
  if (name === "") return "Provision";
  return `Provision ${name.charAt(0).toLocaleLowerCase("fr-FR")}${name.slice(1)}`;
}

function potName(form: SetAsideForm, ctx: SetAsideContext): string {
  if (form.pot === NEW_POT) return newPotName(form.billName);
  return ctx.pots.find((p) => p.id === form.pot)?.name ?? "";
}

export type SetAsideFormView = {
  /** _29,17 € par mois_, the cycle's figure (null while incomplete). */
  proposed: string | null;
  /** _Pour être prêt en juillet : 50 € par mois pendant 7 mois_ and its figure. */
  catchUp: { text: string; monthly: Cents } | null;
  summary: { title: string; lines: string[] };
  /** Live pots, then _Nouvelle poche dans …_ per savings account. */
  potOptions: { value: string; label: string; accountId?: string }[];
};

export function setAsideFormView(
  form: SetAsideForm,
  ctx: SetAsideContext,
): SetAsideFormView {
  const p = proposal(form);
  const catchUpText = p ? setAsideCatchUpText(p, form.billMonth) : null;
  const potOptions: SetAsideFormView["potOptions"] = [
    ...ctx.pots
      .filter((pot) => pot.archivedAt === null)
      .map((pot) => ({ value: pot.id, label: pot.name })),
    ...liveSavingsAccounts(ctx.accounts).map((a) => ({
      value: `${NEW_POT}:${a.id}`,
      label: `Nouvelle poche dans ${a.name}`,
      accountId: a.id,
    })),
  ];
  const summary =
    form.billAmount !== null && form.monthly !== null && form.billName.trim()
      ? setAsideSummary(
          {
            billName: form.billName.trim(),
            billAmount: form.billAmount,
            billMonth: form.billMonth,
            monthlyAmount: form.monthly,
            fromMonth: form.fromMonth,
            pot:
              form.pot === NEW_POT
                ? {
                    newPot: {
                      accountId: (form.newPotAccountId ?? "") as Id,
                      name: potName(form, ctx),
                      icon: "savings",
                      startingBalance: 0 as Cents,
                    },
                  }
                : { potId: form.pot as Id },
          },
          potName(form, ctx),
        )
      : { title: "", lines: [] };
  return {
    proposed: p ? `${formatMoney(p.cycle)} par mois` : null,
    catchUp:
      p?.catchUp && catchUpText
        ? { text: catchUpText, monthly: p.catchUp.monthly }
        : null,
    summary,
    potOptions,
  };
}

/** The pot select's value for the form's state. */
export function potSelectValue(form: SetAsideForm): string {
  return form.pot === NEW_POT ? `${NEW_POT}:${form.newPotAccountId}` : form.pot;
}

/** The pot select changed. */
export function setSetAsidePot(
  form: SetAsideForm,
  value: string,
): SetAsideForm {
  if (value.startsWith(`${NEW_POT}:`)) {
    return {
      ...form,
      pot: NEW_POT,
      newPotAccountId: value.slice(NEW_POT.length + 1),
    };
  }
  return { ...form, pot: value };
}

export type SetAsideValidation =
  | { ok: true; body: SetAsideRequest }
  | { ok: false; errors: SetAsideErrors };

const readDay = (text: string): number | null => {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 31 ? n : null;
};

/** The client's ids for what a set-aside makes, made once per dialog. */
export type SetAsideIds = { potId: Id; billId: Id; savingsLineId: Id };

/**
 * Every field at once (on submit), then the body. `ids` are made once per
 * dialog, so a retry after a lost answer names the same set-aside, which
 * the server then returns instead of writing it twice.
 */
export function validateSetAsideForm(
  form: SetAsideForm,
  ctx: SetAsideContext,
  ids: SetAsideIds,
): SetAsideValidation {
  const errors: SetAsideErrors = {};
  const billName = form.billName.trim();
  if (billName === "") errors.billName = SCHEMA_MESSAGES.lineName;
  if (form.billAmount === null) {
    errors.billAmount = form.billAmountError ?? SCHEMA_MESSAGES.amountMissing;
  }
  const day = readDay(form.billDueDay);
  if (day === null) errors.billDueDay = SCHEMA_MESSAGES.dayOutOfRange;
  if (form.billGroupId === "") {
    errors.billGroupId = SCHEMA_MESSAGES.invalidRequest;
  }
  const potGone =
    form.pot !== NEW_POT &&
    !ctx.pots.some((p) => p.id === form.pot && p.archivedAt === null);
  if (
    (form.pot === NEW_POT && !form.newPotAccountId) ||
    potGone ||
    form.savingsGroupId === ""
  ) {
    errors.pot = SCHEMA_MESSAGES.savingsWithoutPot;
  }
  if (form.monthly === null) errors.monthly = SCHEMA_MESSAGES.amountMissing;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const body: SetAsideRequest = {
    billId: ids.billId,
    savingsLineId: ids.savingsLineId,
    ...(form.replacesLineId ? { replacesLineId: form.replacesLineId } : {}),
    billName,
    billAmount: form.billAmount as Cents,
    frequency: form.frequency,
    billMonth: form.billMonth,
    billDueDay: day as number,
    billGroupId: form.billGroupId as Id,
    savingsGroupId: form.savingsGroupId as Id,
    accountId: (form.accountId ?? null) as Id | null,
    pot:
      form.pot === NEW_POT
        ? {
            newPot: {
              id: ids.potId,
              accountId: form.newPotAccountId as Id,
              name: newPotName(billName),
              icon: "savings",
              startingBalance: 0 as Cents,
              targetAmount: null,
              targetMonth: null,
            },
          }
        : { potId: form.pot as Id },
    monthlyAmount: form.monthly as Cents,
    fromMonth: form.fromMonth,
    // No field of its own (plan.md draws none): the savings leave on the
    // bill's day.
    savingsDueDay: day as number,
  };
  const parsed = setAsideRequestSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      errors: {
        monthly:
          parsed.error.issues[0]?.message ?? SCHEMA_MESSAGES.invalidRequest,
      },
    };
  }
  return { ok: true, body };
}

/**
 * Where a set-aside's save stands across _Réessayer_: the body sent whose
 * answer was lost (no connection, a 5xx), or null. While it is set the
 * dialog's fields are locked and a retry sends that body again, so the
 * server, idempotent on its ids, finds what it may already have written.
 */
export type SetAsideSaveState = { sent: SetAsideRequest | null };

/** Sends the set-aside (the one sent before, after a lost answer), keeping `state`. */
export async function sendSetAside<T>(
  body: SetAsideRequest,
  state: SetAsideSaveState,
  post: (body: SetAsideRequest) => Promise<T>,
): Promise<T> {
  const sending = state.sent ?? body;
  try {
    const made = await post(sending);
    state.sent = null;
    return made;
  } catch (error) {
    // An answer that says it didn't land (4xx) unlocks the form.
    state.sent = mayHaveLanded(error) ? sending : null;
    throw error;
  }
}
