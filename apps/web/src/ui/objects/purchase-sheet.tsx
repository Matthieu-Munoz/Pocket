"use client";

import {
  type Cents,
  OBJECTS_COPY,
  type PurchaseInput,
  type PurchaseWhen,
  purchaseView,
} from "@pocket/shared";
import { type CSSProperties, useEffect, useState } from "react";
import { rawCents } from "@/ui/add/amount";
import { tried } from "@/ui/discover/tried";
import { MoneyInText } from "@/ui/pocket/money-text";
import { createSettler } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import {
  SegmentedButtons,
  type SegmentedOptions,
} from "@/ui/system/segmented-buttons";
import { useValueFade } from "@/ui/system/use-value-motion";
import { AmountEntry } from "./amount-entry";
import { percent } from "./look";
import { SheetKeypad, useSheetAmount } from "./sheet-keypad";
import { SheetActions } from "./sheet-rows";

export type PurchaseTest = { amount: Cents; when: PurchaseWhen };

/**
 * _Tester un achat_ (home.md § Testing a purchase): a price in pencil, one
 * sentence that answers, when to pay, and what would be left in this month
 * and the two after. Nothing is kept until one of its buttons is pressed.
 */
export function PurchaseSheet({
  input,
  when: start = "now",
  onAdd,
  onBought,
}: {
  input: PurchaseInput;
  /** `next` when Home shows next month. */
  when?: PurchaseWhen;
  /** _Ajouter au plan_: its form, filled in. */
  onAdd: (test: PurchaseTest) => void;
  /** _C’est déjà acheté_: logged at once. Without an account to log on, none. */
  onBought?: (test: PurchaseTest) => void;
}) {
  const { raw, entry, onKey } = useSheetAmount("");
  const [when, setWhen] = useState<PurchaseWhen>(start);
  const test = { amount: rawCents(raw) ?? 0, when };
  const view = purchaseView(input, test);
  const verdict = useValueFade<HTMLParagraphElement>(view.verdict);

  const { ready } = view;
  useEffect(() => {
    if (ready) tried("test");
  }, [ready]);

  // Spoken once typing pauses, not at every digit.
  const [said, setSaid] = useState("");
  const [settler] = useState(() => createSettler("", setSaid));
  useEffect(() => settler.push(view.verdict), [settler, view.verdict]);
  useEffect(() => settler.cancel, [settler]);

  return (
    <form
      noValidate
      className="text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        if (view.ready) onAdd(test);
      }}
    >
      <AmountEntry {...entry} />
      <p
        ref={verdict}
        className={cx(
          "grid min-h-12.5 content-center text-center text-balance",
          view.ready ? "text-object-sheet-hero" : "text-body-large text-pencil",
        )}
      >
        <span>
          <MoneyInText text={view.verdict} />
        </span>
      </p>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      <div className="my-3">
        <SegmentedButtons
          plain
          label={OBJECTS_COPY.test}
          options={
            view.choices.map((choice) => ({
              value: choice.when,
              label: choice.label,
            })) as unknown as SegmentedOptions<PurchaseWhen>
          }
          value={when}
          onChange={setWhen}
        />
      </div>
      <ul className="@container/months text-object-label-loose/6">
        {view.months.map((month) => (
          <Month key={month.label} month={month} />
        ))}
      </ul>
      <SheetActions>
        <Button type="submit" size="object" disabled={!view.ready}>
          {OBJECTS_COPY.addToPlan}
        </Button>
        {view.canBeBought && onBought ? (
          <Button
            size="object"
            variant="text"
            disabled={!view.ready}
            onClick={() => onBought(test)}
          >
            {OBJECTS_COPY.alreadyBought}
          </Button>
        ) : null}
      </SheetActions>
      <SheetKeypad onKey={onKey} />
    </form>
  );
}

/** What a month would have left: its bar follows the price, its amount fades. */
function Month({
  month,
}: {
  month: ReturnType<typeof purchaseView>["months"][number];
}) {
  const left = useValueFade<HTMLSpanElement>(month.left);
  return (
    <li className="grid min-h-9 grid-cols-[1fr_auto] items-center gap-x-2.5 @min-object-md/months:grid-cols-[4.75rem_minmax(0,1fr)_5.75rem]">
      <span className="sr-only">{month.spoken}</span>
      <span aria-hidden>{month.label}</span>
      <span
        aria-hidden
        data-short={month.short || undefined}
        className="obj-month m-bar @max-object-md/months:order-last @max-object-md/months:col-span-2"
        style={{ inlineSize: percent(month.width) }}
      >
        <span
          className="obj-month-level m-bar"
          style={{ "--level": month.level } as CSSProperties}
        />
      </span>
      <span
        ref={left}
        aria-hidden
        className="text-end font-medium num-pencil text-pencil"
      >
        {month.left}
      </span>
    </li>
  );
}
