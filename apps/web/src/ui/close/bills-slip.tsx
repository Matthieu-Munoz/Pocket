"use client";

import {
  type Cents,
  CLOTURE_COPY,
  type DueItem,
  dayOrdinal,
  formatMoney,
  monthName,
  parseIsoDate,
} from "@pocket/shared";
import { useId, useState } from "react";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { wideSeparators } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { cx } from "@/ui/system/cx";
import { SlipTitle } from "./close-parts";

const C = CLOTURE_COPY;

/** _le 10 novembre_. */
const dueWhen = (date: string) => {
  const [, m, d] = parseIsoDate(date as never);
  return `le ${dayOrdinal(d)} ${monthName(m, "long")}`;
};

/** The figure big on a slip: euros, then the cents smaller. */
export function SlipFigure({
  cents,
  pencil,
}: {
  cents: Cents;
  pencil: boolean;
}) {
  const text = formatMoney(cents, { centsMode: "always" });
  const at = text.lastIndexOf(",");
  return (
    <p
      aria-hidden
      className={cx(
        "cl-big [font-feature-settings:'lnum','pnum']!",
        pencil ? "num-pencil text-pencil" : "num-ink",
      )}
    >
      {wideSeparators(text.slice(0, at))}
      <small>{text.slice(at)}</small>
    </p>
  );
}

/**
 * One bill to confirm: _Électricité_, _Prévue le 10 novembre, à confirmer_,
 * its planned amount in pencil; _Valider 68 €_, _Autre montant_, _Pas payée
 * en novembre_.
 */
export function DueSlip({
  titleId,
  name,
  item,
  month,
  onPaid,
  onOther,
  onNotPaid,
}: {
  titleId: string;
  name: string;
  item: DueItem;
  /** _novembre_. */
  month: string;
  onPaid: () => void;
  onOther: () => void;
  onNotPaid: () => void;
}) {
  return (
    <>
      <SlipTitle id={titleId}>{name}</SlipTitle>
      <p className="mt-0.5 text-body-large text-on-surface-variant">
        {C.due(dueWhen(item.dueDate))}
      </p>
      <SlipFigure cents={item.planned as Cents} pencil />
      <div className="mt-4 flex flex-wrap gap-2 [&>*]:min-w-36 [&>*]:flex-1">
        <Button variant="primary" onClick={onPaid}>
          {C.validate(formatMoney(item.planned))}
        </Button>
        <Button variant="tonal" aria-haspopup="dialog" onClick={onOther}>
          {C.otherAmount}
        </Button>
      </div>
      <div className="mt-2 flex justify-center">
        <Button variant="text" onClick={onNotPaid}>
          {C.notPaidIn(month)}
        </Button>
      </div>
    </>
  );
}

/** Pencil and ink fade into each other as fast as the checkbox. */
const INK =
  "transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast)";

export type BillChoice = { ticked: boolean; amount: Cents };

/**
 * Several bills: one slip, every one ticked (a checkbox each). Untick what
 * wasn't paid, press an amount to change it, one button for all of them.
 */
export function BillsSlip({
  titleId,
  items,
  nameOf,
  choices,
  onTick,
  onAmount,
  onAll,
}: {
  titleId: string;
  items: readonly DueItem[];
  nameOf: (lineId: string) => string;
  choices: ReadonlyMap<string, BillChoice>;
  onTick: (lineId: string, ticked: boolean) => void;
  onAmount: (item: DueItem) => void;
  onAll: () => void;
}) {
  const ticked = items.filter((i) => choices.get(i.lineId)?.ticked ?? true);
  return (
    <>
      <SlipTitle id={titleId}>{C.billsTitle}</SlipTitle>
      <p className="mt-0.5 text-body-large text-on-surface-variant">
        {C.billsSub}
      </p>
      <ul className="-mx-4 mt-2.5 flex flex-col">
        {items.map((item) => {
          const choice = choices.get(item.lineId) ?? {
            ticked: true,
            amount: item.planned as Cents,
          };
          const name = nameOf(item.lineId);
          const amount = formatMoney(choice.amount);
          return (
            <li key={item.lineId}>
              <Checkbox
                label={
                  <span
                    className={cx(
                      INK,
                      !choice.ticked && "line-through text-pencil",
                    )}
                  >
                    {name}
                  </span>
                }
                checked={choice.ticked}
                onChange={(on) => onTick(item.lineId, on)}
                trailing={
                  <Button
                    variant="text"
                    aria-haspopup="dialog"
                    aria-label={C.changeAmount(name, amount)}
                    className={cx(
                      "me-2 shrink-0",
                      INK,
                      choice.amount === item.planned
                        ? "num-pencil text-pencil!"
                        : "num-ink text-on-surface!",
                      !choice.ticked && "line-through",
                    )}
                    onClick={() => onAmount(item)}
                  >
                    {amount}
                  </Button>
                }
              />
            </li>
          );
        })}
      </ul>
      <Button variant="primary" fullWidth className="mt-4" onClick={onAll}>
        {C.validateBills(ticked.length, items.length)}
      </Button>
    </>
  );
}

/**
 * _Autre montant_: _Montant payé, Électricité_, the amount (Pocket's keys
 * on a phone), _3,20 € de plus que prévu_, _Valider_.
 */
export function PaidSheet({
  target,
  onClose,
  onPaid,
}: {
  target: { name: string; planned: Cents; amount: Cents } | null;
  onClose: () => void;
  onPaid: (amount: Cents) => void;
}) {
  return (
    <ObjectSheet
      open={target !== null}
      onClose={onClose}
      title={target ? C.paidTitle(target.name) : ""}
    >
      {target ? (
        <PaidForm
          key={`${target.name}:${target.amount}`}
          target={target}
          onPaid={onPaid}
        />
      ) : null}
    </ObjectSheet>
  );
}

function PaidForm({
  target,
  onPaid,
}: {
  target: { planned: Cents; amount: Cents };
  onPaid: (amount: Cents) => void;
}) {
  const { raw, entry, onKey } = useSheetAmount(rawFromCents(target.amount));
  const cents = rawCents(raw);
  const diff = cents ? cents - target.planned : 0;
  const hint = useId();
  const [sent, setSent] = useState(false);
  return (
    <form
      noValidate
      className="flex flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (!cents || sent) return;
        setSent(true);
        onPaid(cents);
      }}
    >
      <AmountEntry {...entry} ink />
      <p
        id={hint}
        aria-live="polite"
        className="min-h-5 text-center text-body-medium text-pencil"
      >
        {diff ? C.diffPlanned(formatMoney(Math.abs(diff)), diff > 0) : ""}
      </p>
      <Button
        type="submit"
        variant="primary"
        fullWidth
        className="mt-4"
        disabled={!cents}
      >
        {C.validateButton}
      </Button>
      <SheetKeypad onKey={onKey} />
    </form>
  );
}
