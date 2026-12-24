"use client";

import {
  type Cents,
  CLOTURE_COPY,
  type DueItem,
  dayOrdinal,
  formatMoney,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthName,
  OBJECTS_COPY,
  parseIsoDate,
  UNDATED_COPY,
  type UndatedWaiting,
} from "@pocket/shared";
import { type ReactNode, useState } from "react";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { ObjectSheet, useSheetDraft } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { useDayCheck } from "@/ui/objects/use-day-check";
import { countsForNote } from "@/ui/pocket/budget-rows";
import { wideSeparators } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { cx } from "@/ui/system/cx";
import { DateField } from "@/ui/system/date-field";
import { Chevron, Disclosure } from "@/ui/system/disclosure";
import { Select } from "@/ui/system/select";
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

/**
 * A purchase with no date the month leaves undone: _Coiffeur_, _25 € prévus,
 * pas encore fait_; _Noter l’achat_, _Déplacer en janvier_ (only _Pas ce
 * mois-ci_ when it is already planned there), _Pas ce mois-ci_.
 */
export function UndoneSlip({
  titleId,
  name,
  item,
  onNote,
  onMove,
  onSkip,
}: {
  titleId: string;
  name: string;
  item: UndatedWaiting;
  onNote: () => void;
  onMove: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <SlipTitle id={titleId}>{name}</SlipTitle>
      <p className="mt-0.5 text-body-large text-on-surface-variant">
        {UNDATED_COPY.undone(item.planned)}
      </p>
      <SlipFigure cents={item.planned} pencil />
      <div className="mt-4 flex flex-wrap gap-2 [&>*]:min-w-fit [&>*]:flex-1">
        <Button variant="primary" aria-haspopup="dialog" onClick={onNote}>
          {UNDATED_COPY.note}
        </Button>
        {item.moveTo ? (
          <Button variant="tonal" onClick={onMove}>
            {UNDATED_COPY.move(item.moveTo)}
          </Button>
        ) : null}
      </div>
      <div className="mt-2 flex justify-center">
        <Button variant="text" onClick={onSkip}>
          {UNDATED_COPY.skip}
        </Button>
      </div>
    </>
  );
}

/** Pencil and ink fade into each other as fast as the checkbox. */
const INK =
  "transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast)";

/** What _Autre montant_ settles: the amount, and when and where it was paid from. */
export type Paid = { amount: Cents; date?: IsoDate; accountId?: Id | null };
export type BillChoice = Paid & { ticked: boolean };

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

/** What the sheet is opened on: the bill and what is known of its payment. */
export type PaidTarget = {
  name: string;
  /** The month it counts for, whatever its date. */
  month: MonthKey;
  planned: Cents;
  amount: Cents;
  date: IsoDate;
  accountId: Id | null;
};

/** What the sheet picks from. */
type PaidFrom = {
  today: IsoDate;
  rules: MonthStartRule[];
  accounts: readonly { id: Id; name: string }[];
};

/**
 * _Autre montant_: _Montant payé, Électricité_, the amount (Pocket's keys
 * on a phone), _3,20 € de plus que prévu_, the date and the account behind
 * one row (HZ-53), _Valider_.
 */
export function PaidSheet({
  target,
  from,
  onClose,
  onPaid,
}: {
  target: PaidTarget | null;
  from: PaidFrom;
  onClose: () => void;
  onPaid: (paid: Required<Paid>) => void;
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
          from={from}
          onPaid={onPaid}
        />
      ) : null}
    </ObjectSheet>
  );
}

function PaidForm({
  target,
  from,
  onPaid,
}: {
  target: PaidTarget;
  from: PaidFrom;
  onPaid: (paid: Required<Paid>) => void;
}) {
  const [date, setDate] = useState(target.date);
  const [accountId, setAccountId] = useState(target.accountId);
  const day = useDayCheck();
  return (
    <AmountForm
      start={target.amount}
      hint={(cents) => {
        const diff = cents ? cents - target.planned : 0;
        return diff ? C.diffPlanned(formatMoney(Math.abs(diff)), diff > 0) : "";
      }}
      moreChanged={
        day.refused || date !== target.date || accountId !== target.accountId
      }
      accepted={day.accepted}
      onAmount={(amount) => onPaid({ amount, date, accountId })}
    >
      <Disclosure
        ref={day.row}
        className="mt-3 border-y border-outline-variant"
        summaryClassName="text-body-large"
        summary={
          <>
            <Chevron className="text-pencil" />
            {OBJECTS_COPY.dateAndAccount}
          </>
        }
      >
        <div className="flex flex-col gap-2 pt-1 pb-3">
          <DateField
            label={HOME_COPY.date}
            value={date}
            max={from.today}
            onChange={setDate}
            onInvalidChange={day.onInvalidChange}
            supportingText={
              countsForNote(date, target.month, from.rules) ?? undefined
            }
          />
          <Select
            label={HOME_COPY.account}
            options={from.accounts.map((a) => ({ value: a.id, label: a.name }))}
            errorText={from.accounts.length ? undefined : HOME_COPY.noPayer}
            value={accountId ?? ""}
            onChange={(event) => setAccountId(event.target.value as Id)}
          />
        </div>
      </Disclosure>
    </AmountForm>
  );
}

/**
 * _Montant pour la poche_ (HZ-57): the leftover's share typed, under it
 * _sur 126,40 €_, the most the pot can take or give.
 */
export function ShareSheet({
  target,
  onClose,
  onShare,
}: {
  target: { put: Cents; max: Cents } | null;
  onClose: () => void;
  onShare: (put: Cents) => void;
}) {
  return (
    <ObjectSheet open={target !== null} onClose={onClose} title={C.shareTitle}>
      {target ? (
        <AmountForm
          start={target.put}
          hint={() => C.goal(formatMoney(target.max))}
          onAmount={onShare}
        />
      ) : null}
    </ObjectSheet>
  );
}

/**
 * The amount, a line under it, what more it takes, then _Valider_ and the
 * keys. Leaving with something changed asks first (`useSheetDraft`).
 */
function AmountForm({
  start,
  hint,
  moreChanged = false,
  accepted,
  onAmount,
  children,
}: {
  start: Cents;
  hint: (cents: Cents | null) => string;
  /** What `children` ask was changed. */
  moreChanged?: boolean;
  /** Whether what `children` ask can be saved. */
  accepted?: () => boolean;
  onAmount: (cents: Cents) => void;
  children?: ReactNode;
}) {
  const { raw, entry, onKey } = useSheetAmount(rawFromCents(start));
  const cents = rawCents(raw);
  const [sent, setSent] = useState(false);
  useSheetDraft((cents !== start || moreChanged) && !sent);
  return (
    <form
      noValidate
      className="flex flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (!cents || sent || accepted?.() === false) return;
        setSent(true);
        onAmount(cents);
      }}
    >
      <AmountEntry {...entry} ink note={hint(cents)} />
      {children}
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
