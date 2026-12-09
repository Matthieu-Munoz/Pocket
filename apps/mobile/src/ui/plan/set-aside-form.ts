// _Provision_ (plan.md § Set-aside (provision)): the form's state, the
// proposal, the summary and the request, pure.
//
// - _À mettre de côté_ follows the proposal (`setAsideProposal`: the bill ÷
//   its cycle, rounded up; the catch-up figure when the first bill comes
//   sooner) until it is typed over.
// - _Poche_ lists the live pots, then _Nouvelle poche dans [compte]_ for
//   each savings account; a new pot is named _Provision [charge]_.
// - _Groupe_ (the bill's) and _Poche_ start unset, so an invalid save lands
//   on them (Phase 4 plan, Task PF3). The savings line goes to the group
//   that already holds savings lines (`savingsGroupFor`).
// - From a bill's editor (_Mettre de côté chaque mois_) the form starts from
//   the bill (`setAsideFromBill`).
import {
  type AccountWithBalance,
  addMonths,
  type Cents,
  capitalize,
  FREQUENCY_LABELS,
  type Group,
  type Id,
  type Line,
  type MonthKey,
  monthsBetween,
  type Pot,
  SCHEMA_MESSAGES,
  type SetAsideProposal,
  type SetAsideRequest,
  setAsideProposal,
  setAsideSummary,
} from "@pocket/shared";
import { CHOOSE_GROUP, newPotIn } from "./copy";
import { readWhole } from "./instalment-form";
import { monthOptions } from "./line-form";

export type SetAsideFrequency = SetAsideRequest["frequency"];

export const SET_ASIDE_FREQUENCIES: readonly {
  value: SetAsideFrequency;
  label: string;
}[] = (["every2", "every3", "every6", "yearly"] as const).map((f) => ({
  value: f,
  label: FREQUENCY_LABELS[f],
}));

const CYCLE: Record<SetAsideFrequency, number> = {
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

export type SetAsideForm = {
  billName: string;
  billAmount: Cents | null;
  billAmountError: string | null;
  frequency: SetAsideFrequency;
  /** The bill's next occurrence (_Mois_). */
  billMonth: MonthKey | null;
  /** _Prélevé le_, as typed. */
  billDueDay: string;
  /** The bill's group. */
  groupId: Id | null;
  /** `pot:<id>` or `new:<accountId>` (_Nouvelle poche dans …_). */
  pot: string | null;
  /** Typed over the proposal; null follows it. */
  monthly: Cents | null;
  monthlyTouched: boolean;
  monthlyError: string | null;
  fromMonth: MonthKey;
  /** Opened from this bill's editor. */
  fromBill: Id | null;
};

export type SetAsideField =
  | "billName"
  | "billAmount"
  | "billMonth"
  | "billDueDay"
  | "groupId"
  | "pot"
  | "monthly";

export const SET_ASIDE_FIELDS: readonly SetAsideField[] = [
  "billName",
  "billAmount",
  "billMonth",
  "billDueDay",
  "groupId",
  "pot",
  "monthly",
];

export type SetAsideErrors = Partial<Record<SetAsideField, string>>;

export function emptySetAsideForm(current: MonthKey): SetAsideForm {
  return {
    billName: "",
    billAmount: null,
    billAmountError: null,
    frequency: "yearly",
    billMonth: null,
    billDueDay: "",
    groupId: null,
    pot: null,
    monthly: null,
    monthlyTouched: false,
    monthlyError: null,
    fromMonth: current,
    fromBill: null,
  };
}

/** The first occurrence of a line from `current` on (its anchor, then every cycle). */
function nextOccurrence(
  anchor: MonthKey,
  cycle: number,
  current: MonthKey,
): MonthKey {
  const behind = monthsBetween(anchor, current);
  return behind > 0
    ? addMonths(anchor, Math.ceil(behind / cycle) * cycle)
    : anchor;
}

/** A non-monthly bill's set-aside, started from the bill; null for other lines. */
export function setAsideFromBill(
  line: Line,
  current: MonthKey,
): SetAsideForm | null {
  if (!offersSetAside(line)) return null;
  const frequency = line.frequency as SetAsideFrequency;
  const anchor = line.anchorMonth ?? line.startMonth;
  return {
    ...emptySetAsideForm(current),
    billName: line.name,
    billAmount: line.amount,
    frequency,
    billMonth: nextOccurrence(anchor, CYCLE[frequency], current),
    billDueDay: line.dueDay === null ? "" : String(line.dueDay),
    groupId: line.groupId,
    fromBill: line.id,
  };
}

/** Whether a line's editor offers _Mettre de côté chaque mois_: a live non-monthly bill not yet paid from a pot. */
export function offersSetAside(line: Line): boolean {
  return (
    line.kind === "bill" &&
    line.archivedAt === null &&
    line.paidFromPotId === null &&
    line.instalmentCount === null &&
    line.frequency in CYCLE
  );
}

/** _Mois_: the bill's next occurrence, within one cycle from this month. */
export function billMonthOptions(
  current: MonthKey,
  frequency: SetAsideFrequency,
  selected: MonthKey | null,
): { value: MonthKey; label: string }[] {
  const options = monthOptions(current, 0, CYCLE[frequency] - 1);
  if (selected !== null && !options.some((o) => o.value === selected)) {
    options.push({
      value: selected,
      label: capitalize(monthOptions(selected, 0, 0)[0]?.label ?? selected),
    });
    options.sort((a, b) => (a.value < b.value ? -1 : 1));
  }
  return options;
}

/** _depuis_: this month to the bill's month (from the next cycle's start otherwise). */
export function fromMonthOptions(
  current: MonthKey,
  billMonth: MonthKey | null,
): { value: MonthKey; label: string }[] {
  const last = billMonth !== null && billMonth > current ? billMonth : current;
  return monthOptions(current, 0, monthsBetween(current, last));
}

/** _Poche_: the live pots, then a new pot in each savings account. */
export function potOptions(
  pots: readonly Pick<Pot, "id" | "name" | "archivedAt">[],
  accounts: readonly Pick<
    AccountWithBalance,
    "id" | "name" | "kind" | "archivedAt"
  >[],
): { value: string; label: string }[] {
  return [
    ...pots
      .filter((p) => p.archivedAt === null)
      .map((p) => ({ value: `pot:${p.id}`, label: p.name })),
    ...accounts
      .filter((a) => a.kind === "savings" && a.archivedAt === null)
      .map((a) => ({ value: `new:${a.id}`, label: newPotIn(a.name) })),
  ];
}

/** A new pot's name: _Provision assurance auto_ for _Assurance auto_. */
export function newPotName(billName: string): string {
  const name = billName.trim();
  return `Provision ${name.charAt(0).toLocaleLowerCase("fr-FR")}${name.slice(1)}`;
}

/** The pot's name for the summary: the chosen pot's, or the new one's. */
export function potNameOf(
  form: SetAsideForm,
  pots: readonly Pick<Pot, "id" | "name">[],
): string | null {
  if (form.pot === null) return null;
  if (form.pot.startsWith("new:")) return newPotName(form.billName);
  return pots.find((p) => `pot:${p.id}` === form.pot)?.name ?? null;
}

/** The proposal for the bill as typed; null until its amount and month are known. */
export function proposalOf(form: SetAsideForm): SetAsideProposal | null {
  if (form.billAmount === null || form.billMonth === null) return null;
  return setAsideProposal(
    form.billAmount,
    form.frequency,
    form.billMonth,
    form.fromMonth,
  );
}

/** _À mettre de côté_: typed, or the proposal (the catch-up when the bill comes sooner). */
export function monthlyOf(form: SetAsideForm): Cents | null {
  if (form.monthlyTouched) return form.monthly;
  const proposal = proposalOf(form);
  if (!proposal) return null;
  return proposal.catchUp?.monthly ?? proposal.cycle;
}

/**
 * The group for the savings line: the one holding the most live savings
 * lines (Épargne in the example), else the bill's.
 */
export function savingsGroupFor(
  groups: readonly Pick<Group, "id" | "archivedAt">[],
  lines: readonly Pick<Line, "kind" | "groupId" | "archivedAt">[],
  billGroupId: Id,
): Id {
  const live = new Set(
    groups.filter((g) => g.archivedAt === null).map((g) => g.id),
  );
  const counts = new Map<Id, number>();
  for (const l of lines) {
    if (l.kind !== "savings" || l.archivedAt !== null) continue;
    if (!live.has(l.groupId)) continue;
    counts.set(l.groupId, (counts.get(l.groupId) ?? 0) + 1);
  }
  let best: Id | null = null;
  for (const [id, n] of counts)
    if (best === null || n > (counts.get(best) ?? 0)) best = id;
  return best ?? billGroupId;
}

/** _Pocket crée :_ and its lines, once the bill, the pot and the amount are known. */
export function summaryOf(
  form: SetAsideForm,
  pots: readonly Pick<Pot, "id" | "name">[],
): { title: string; lines: string[] } | null {
  const potName = potNameOf(form, pots);
  const monthly = monthlyOf(form);
  const name = form.billName.trim();
  if (
    potName === null ||
    monthly === null ||
    monthly <= 0 ||
    name === "" ||
    form.billAmount === null ||
    form.billMonth === null ||
    form.pot === null
  )
    return null;
  return setAsideSummary(
    {
      billName: name,
      billAmount: form.billAmount,
      billMonth: form.billMonth,
      monthlyAmount: monthly,
      fromMonth: form.fromMonth,
      pot: form.pot.startsWith("new:")
        ? {
            newPot: {
              accountId: form.pot.slice(4) as Id,
              name: potName,
              icon: "savings",
              startingBalance: 0,
            },
          }
        : { potId: form.pot.slice(4) as Id },
    },
    potName,
  );
}

export type SetAsideValidation =
  | { ok: true; body: SetAsideRequest }
  | { ok: false; errors: SetAsideErrors; fields: SetAsideField[] };

/** Every field checked at once (on submit), first message per field. */
export function validateSetAside(
  form: SetAsideForm,
  ctx: {
    groups: readonly Pick<Group, "id" | "archivedAt">[];
    lines: readonly Pick<Line, "kind" | "groupId" | "archivedAt">[];
    defaultAccountId: Id | null;
    /** A new pot's id, chosen once (a second press after a lost answer). */
    newPotId: Id;
  },
): SetAsideValidation {
  const errors: SetAsideErrors = {};
  const billName = form.billName.trim();
  if (billName === "") errors.billName = SCHEMA_MESSAGES.lineName;
  if (form.billAmount === null)
    errors.billAmount = form.billAmountError ?? SCHEMA_MESSAGES.amountMissing;
  if (form.billMonth === null)
    errors.billMonth = SCHEMA_MESSAGES.onceWithoutMonth;
  const day = readWhole(form.billDueDay);
  if (day === null || !Number.isInteger(day) || day < 1 || day > 31)
    errors.billDueDay = SCHEMA_MESSAGES.dayOutOfRange;
  if (form.groupId === null) errors.groupId = CHOOSE_GROUP;
  if (form.pot === null) errors.pot = SCHEMA_MESSAGES.savingsWithoutPot;
  const monthly = monthlyOf(form);
  if (form.monthlyTouched && form.monthly === null)
    errors.monthly = form.monthlyError ?? SCHEMA_MESSAGES.amountMissing;

  const fields = SET_ASIDE_FIELDS.filter((f) => errors[f] !== undefined);
  if (
    fields.length > 0 ||
    form.billAmount === null ||
    form.billMonth === null ||
    form.groupId === null ||
    form.pot === null ||
    monthly === null
  )
    return { ok: false, errors, fields };
  const potName = newPotName(billName);
  return {
    ok: true,
    body: {
      billName,
      billAmount: form.billAmount,
      frequency: form.frequency,
      billMonth: form.billMonth,
      billDueDay: day as number,
      billGroupId: form.groupId,
      savingsGroupId: savingsGroupFor(ctx.groups, ctx.lines, form.groupId),
      accountId: ctx.defaultAccountId,
      pot: form.pot.startsWith("new:")
        ? {
            newPot: {
              id: ctx.newPotId,
              accountId: form.pot.slice(4) as Id,
              name: potName,
              icon: "savings",
              startingBalance: 0,
            },
          }
        : { potId: form.pot.slice(4) as Id },
      monthlyAmount: monthly,
      fromMonth: form.fromMonth,
      // The savings transfer on the bill's day: the form has no field for it.
      savingsDueDay: day as number,
    },
  };
}
