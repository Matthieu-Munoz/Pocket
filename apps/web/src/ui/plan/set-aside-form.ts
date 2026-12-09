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
  occursIn,
  type Pot,
  SCHEMA_MESSAGES,
  type SetAsideRequest,
  setAsideCatchUpText,
  setAsideProposal,
  setAsideRequestSchema,
  setAsideSummary,
} from "@pocket/shared";
import { kindForGroup } from "./group-style";

export type SetAsideFrequency = SetAsideRequest["frequency"];

export const SET_ASIDE_FREQUENCIES: readonly SetAsideFrequency[] = [
  "every2",
  "every3",
  "every6",
  "yearly",
];

export type SetAsideForm = {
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
  /** _depuis_. */
  fromMonth: MonthKey;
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
    billName: "",
    billAmount: null,
    billAmountError: null,
    frequency: "yearly",
    // A full cycle ahead (yearly: 12 payments, no catch-up) until the owner
    // picks the bill's month.
    billMonth: addMonths(ctx.current, 11),
    firstBillMonth: ctx.current,
    billDueDay: "",
    billGroupId: "",
    accountId: ctx.defaultAccountId,
    pot: NEW_POT,
    newPotAccountId: liveSavingsAccounts(ctx.accounts)[0]?.id ?? null,
    savingsGroupId: savingsGroup(ctx.groups)?.id ?? "",
    monthly: null,
    monthlyTyped: false,
    fromMonth: ctx.current,
  };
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
 * cycle until the owner types one.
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
  if (next.monthlyTyped) return next;
  return { ...next, monthly: proposal(next)?.cycle ?? null };
}

/**
 * The bill's next occurrence after `current` (within a cycle of 12). Never
 * `current` itself: the bill's own line is archived on save and still plans
 * the month it's archived in, so this month's occurrence (paid or still due)
 * stays its; the set-aside's bill would count it a second time.
 */
function nextOccurrence(line: Line, current: MonthKey): MonthKey {
  for (let i = 1; i <= 12; i++) {
    const month = addMonths(current, i);
    if (occursIn(line, month)) return month;
  }
  const anchor = line.anchorMonth;
  return anchor !== null && anchor > current ? anchor : addMonths(current, 11);
}

/** A yearly (or every 2, 3, 6 months) bill's _Mettre de côté chaque mois_. */
export function setAsideFromBill(
  line: Line,
  ctx: SetAsideContext,
): SetAsideForm {
  const frequency = (SET_ASIDE_FREQUENCIES as readonly string[]).includes(
    line.frequency,
  )
    ? (line.frequency as SetAsideFrequency)
    : "yearly";
  return setSetAsideBill(
    {
      ...emptySetAsideForm(ctx),
      billName: line.name,
      billDueDay: line.dueDay === null ? "" : String(line.dueDay),
      billGroupId: line.groupId,
      accountId: line.defaultAccountId ?? ctx.defaultAccountId,
      firstBillMonth: addMonths(ctx.current, 1),
    },
    {
      billAmount: line.amount,
      frequency,
      billMonth: nextOccurrence(line, ctx.current),
    },
  );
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

/**
 * Every field at once (on submit), then the body. `newPotId` is made once
 * per dialog, so a retry after a lost answer reuses the pot the first made.
 */
export function validateSetAsideForm(
  form: SetAsideForm,
  ctx: SetAsideContext,
  newPotId: Id,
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
              id: newPotId,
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
