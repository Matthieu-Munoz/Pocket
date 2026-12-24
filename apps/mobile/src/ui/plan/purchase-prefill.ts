// _Ajouter au plan_, from _Tester un achat_ (home.md § Testing a purchase):
// what was tested opens the plan's own form filled in, where a name and a
// group are left to give, and the save is told with _Annuler_ on the screen
// it goes back to. Kept for that one form: it takes it as it opens.
import {
  budgetMonthOf,
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  type PlanAheadStart,
  parseIsoDate,
} from "@pocket/shared";
import { router } from "expo-router";
import { sessionStore } from "../session-store";
import type { InstalmentForm } from "./instalment-form";
import { emptyLineForm, type LineForm } from "./line-form";

export type PurchasePrefill =
  /** _Maintenant_, _En janvier_: once, in that month. */
  | {
      kind: "once";
      amount: Cents;
      month: MonthKey;
      accountId: Id | null;
      /** From Add (_Prévois-le_), which knows them. */
      name?: string;
      groupId?: Id | null;
    }
  /** _En 3 fois_: from this month, on today's day. */
  | {
      kind: "three";
      amount: Cents;
      today: IsoDate;
      month: MonthKey;
      accountId: Id | null;
    };

const NEW_LINE = {
  pathname: "/plan/line/[id]",
  params: { id: "new" },
} as const;

const waiting = sessionStore<PurchasePrefill | null>(null);

/** What `when` adds, with today's budget month and the one after. */
export function prefillOf(
  when: "now" | "three" | "next",
  i: {
    amount: Cents;
    today: IsoDate;
    rules: readonly MonthStartRule[];
    next: MonthKey;
    accountId: Id | null;
  },
): PurchasePrefill {
  const { amount, today, accountId } = i;
  const month = budgetMonthOf(today, [...i.rules]);
  return when === "three"
    ? { kind: "three", amount, today, month, accountId }
    : {
        kind: "once",
        amount,
        month: when === "next" ? i.next : month,
        accountId,
      };
}

/** Opens the form `fill` is for. */
export function openPrefilled(fill: PurchasePrefill): void {
  waiting.set(fill);
  if (fill.kind === "three") router.push("/plan/instalment/new");
  else router.push(NEW_LINE);
}

/** _Pas encore acheté ? Prévois-le_: the form takes Add's place. */
export function planAhead(start: PlanAheadStart, accountId: Id | null): void {
  const { amount, name, groupId, startMonth: month } = start;
  waiting.set({ kind: "once", amount, month, accountId, name, groupId });
  router.replace(NEW_LINE);
}

/** The prefill of the form that opens; read as it mounts, then let go. */
export const purchasePrefill = {
  get: <K extends PurchasePrefill["kind"]>(kind: K) => {
    const fill = waiting.get();
    return fill?.kind === kind
      ? (fill as Extract<PurchasePrefill, { kind: K }>)
      : null;
  },
  done: () => waiting.set(null),
};

/** A _Dépense sans date fixe_, _Une seule fois_; no group yet, unless told. */
export function onceForm(fill: Extract<PurchasePrefill, { kind: "once" }>) {
  return {
    ...emptyLineForm({
      groupId: fill.groupId ?? "",
      kind: "spending",
      startMonth: fill.month,
      defaultAccountId: fill.accountId,
    }),
    name: fill.name ?? "",
    amount: fill.amount > 0 ? fill.amount : null,
    frequency: "once",
    undated: true,
  } satisfies LineForm;
}

/** Three payments from this month, on today's day. */
export function threeForm(
  start: InstalmentForm,
  fill: Extract<PurchasePrefill, { kind: "three" }>,
): InstalmentForm {
  return {
    ...start,
    total: fill.amount,
    count: "3",
    firstMonth: fill.month,
    dueDay: String(parseIsoDate(fill.today)[2]),
    accountId: fill.accountId ?? start.accountId,
  };
}
