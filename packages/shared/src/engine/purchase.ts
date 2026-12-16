// _Tester un achat_: would this price fit (docs/design/screens/home.md §
// Testing a purchase)? Nothing is kept.
import { type Cents, type MonthKey, parseMonthKey } from "../domain/primitives";
import { capitalize, monthName } from "../format/dates";
import { formatMoney } from "../format/money";
import { instalmentSchedule } from "./schedule";
import type { ComingMonth } from "./types";

/** Paid now, in three months' payments from now, or next month. */
export type PurchaseWhen = "now" | "three" | "next";

export type PurchaseInput = {
  /** Today's budget month, and its _Reste à dépenser_. */
  month: MonthKey;
  forecast: Cents;
  /** The two months after it (`comingMonths`): the margins À venir shows. */
  coming: readonly Pick<ComingMonth, "month" | "margin">[];
};

export type PurchaseTest = {
  /** One sentence; empty without a price. */
  verdict: string;
  ok: boolean;
  /** _Décembre_ and the two months after it, once paid. */
  months: { label: string; left: Cents }[];
};

/**
 * Yes when no month the purchase touches ends below zero. On a no, the first
 * one that does is named, or the choice that would work: next month, else in
 * three.
 */
export function testPurchase(
  input: PurchaseInput,
  { amount, when }: { amount: Cents; when: PurchaseWhen },
): PurchaseTest {
  const months = [
    { month: input.month, margin: input.forecast },
    ...input.coming.slice(0, 2),
  ];
  const paid = paymentsOf(amount, when);
  const left = months.map(({ month, margin }, i) => ({
    label: capitalize(nameOf(month)),
    left: margin - (paid[i] ?? 0),
  }));
  if (amount <= 0) return { verdict: "", ok: false, months: left };

  /** The first month the payments break, or −1. */
  const broken = (payments: Cents[]) =>
    months.findIndex(
      ({ margin }, i) => (payments[i] ?? 0) > 0 && margin < (payments[i] ?? 0),
    );
  const next = nameOf(months[1]?.month ?? input.month);
  const at = broken(paid);
  const yes = {
    now: "Oui, ça passe.",
    three: "Oui, en 3 fois.",
    next: `Oui, en ${next}.`,
  };
  if (at < 0) return { verdict: yes[when], ok: true, months: left };

  const missing = `il manquerait ${formatMoney(-(left[at]?.left ?? 0))}`;
  let verdict = `Non, ${missing} en ${nameOf(months[at]?.month ?? input.month)}.`;
  if (when === "now") {
    if (broken(paymentsOf(amount, "next")) < 0)
      verdict = `Pas ce mois-ci, ${missing}. En ${next}, oui.`;
    else if (broken(paymentsOf(amount, "three")) < 0)
      verdict = `Pas d’un coup, ${missing}. En 3 fois, oui.`;
  }
  return { verdict, ok: false, months: left };
}

const nameOf = (month: MonthKey) => monthName(parseMonthKey(month)[1], "long");

/** What each month pays, this one first. */
function paymentsOf(amount: Cents, when: PurchaseWhen): Cents[] {
  if (amount <= 0) return [];
  if (when === "next") return [0, amount];
  // 1, 2 or 4 cents leave a third payment of nothing: no such plan exists.
  if (when === "now" || amount <= 2 * Math.ceil(amount / 3)) return [amount];
  return instalmentSchedule(amount, 3);
}
