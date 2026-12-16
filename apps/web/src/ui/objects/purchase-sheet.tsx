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
  const { raw, onRaw, onKey } = useSheetAmount("");
  const [when, setWhen] = useState<PurchaseWhen>(start);
  const test = { amount: rawCents(raw) ?? 0, when };
  const view = purchaseView(input, test);
  const verdict = useValueFade<HTMLParagraphElement>(view.verdict);

  // Spoken once typing pauses, not at every digit.
  const [said, setSaid] = useState("");
  const [settler] = useState(() => createSettler("", setSaid));
  useEffect(() => settler.push(view.verdict), [settler, view.verdict]);
  useEffect(() => settler.cancel, [settler]);

  return (
    <div className="text-on-surface">
      <AmountEntry raw={raw} onRaw={onRaw} />
      <p
        ref={verdict}
        className={cx(
          "grid min-h-12.5 content-center text-center text-balance",
          view.ready
            ? "text-[1.1875rem]/[1.5625rem] font-semibold"
            : "text-[1rem]/[1.5rem] text-pencil",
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
      <ul className="@container/months text-[0.9375rem]/[1.5rem]">
        {view.months.map((month) => (
          <li
            key={month.label}
            className="grid min-h-9 grid-cols-[1fr_auto] items-center gap-x-2.5 @min-[17rem]/months:grid-cols-[4.75rem_minmax(0,1fr)_5.75rem]"
          >
            <span className="sr-only">{month.spoken}</span>
            <span aria-hidden>{month.label}</span>
            <span
              aria-hidden
              data-short={month.short || undefined}
              className="obj-month @max-[17rem]/months:order-last @max-[17rem]/months:col-span-2"
              style={{ inlineSize: percent(month.width) }}
            >
              {month.level > 0 ? (
                <span
                  className="obj-month-level"
                  style={{ "--level": month.level } as CSSProperties}
                />
              ) : null}
            </span>
            <span
              aria-hidden
              className="text-end font-medium num-pencil text-pencil"
            >
              {month.left}
            </span>
          </li>
        ))}
      </ul>
      <SheetActions>
        <Button
          size="object"
          disabled={!view.ready}
          onClick={() => onAdd(test)}
        >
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
    </div>
  );
}
