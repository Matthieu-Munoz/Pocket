// The sheet of _Tester un achat_ (docs/design/screens/home.md § Testing a
// purchase): `testPurchase`, ready to draw.
import type { Cents } from "../../domain/primitives";
import {
  type PurchaseInput,
  type PurchaseWhen,
  testPurchase,
} from "../../engine/purchase";
import { formatMoney, spokenMoney } from "../../format/money";
import { OBJECTS_COPY } from "./copy";
import { monthWord } from "./words";

export type PurchaseView = {
  choices: { when: PurchaseWhen; label: string; selected: boolean }[];
  /** The answer, or _Combien coûte-t-il ?_ without a price. */
  verdict: string;
  ok: boolean;
  /** There is a price: the buttons can be pressed. */
  ready: boolean;
  months: {
    label: string;
    /** In pencil: _42,15 €_, _−42,15 €_. */
    left: string;
    /** The bar: what the month had, of the month that has the most. */
    width: number;
    /** What stays of it, 0 to 1. */
    level: number;
    /** Below zero: hatched. */
    short: boolean;
    spoken: string;
  }[];
  /** _C’est déjà acheté_ shows. */
  canBeBought: boolean;
};

export function purchaseView(
  input: PurchaseInput,
  test: { amount: Cents; when: PurchaseWhen },
): PurchaseView {
  const { verdict, ok, months } = testPurchase(input, test);
  const before = [input.forecast, ...input.coming.map((c) => c.margin)].map(
    (c) => Math.max(0, c),
  );
  const most = Math.max(...before);
  const next = input.coming[0];
  const label = {
    now: "Maintenant",
    three: "En 3 fois",
    next: `En ${next ? monthWord(next.month) : ""}`,
  };
  return {
    choices: (["now", "three", "next"] as const).map((when) => ({
      when,
      label: label[when],
      selected: when === test.when,
    })),
    verdict: verdict || OBJECTS_COPY.askPrice,
    ok,
    ready: test.amount > 0,
    months: months.map(({ label, left }, i) => {
      const had = before[i] ?? 0;
      return {
        label,
        left: formatMoney(left),
        width: most > 0 ? had / most : 0,
        level: had > 0 ? Math.max(0, left) / had : 0,
        short: left < 0,
        spoken: `${label}, ${spokenMoney(left, { planned: true })}`,
      };
    }),
    canBeBought: test.when === "now",
  };
}
