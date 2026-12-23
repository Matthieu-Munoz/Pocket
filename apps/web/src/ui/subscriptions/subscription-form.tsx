"use client";
import {
  SUBSCRIPTIONS_COPY as C,
  dayOrdinal,
  formatDayMonth,
  formatMoney,
  type Id,
  monthName,
  type Renewal,
  type Renewals,
  withDe,
} from "@pocket/shared";
import { useRef, useState } from "react";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import { SaveError, useFutureSave } from "@/ui/ahead/forecast";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
// The sheets of Abonnements (subscriptions.md § Sheets): _Nouvel abonnement_
// and _Nouveau prix de …_. A module of its own, loaded once the screen is up
// (first-load budget, e2e/first-load.spec.ts): the keypad, the pick rows and
// the discard dialog aren't on the screen's first paint.
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { useDialogGuard } from "@/ui/system/form-feedback";
import { Reveal } from "@/ui/system/reveal";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { SCREEN_COPY } from "./copy";
import { knownBill } from "./known-bill";

/**
 * The price sheet's live line: what the typed price changes from the next
 * payment on (_Dès le 15 déc., 24 € de plus par an_), _Le prix actuel_ when
 * it is the stored one, nothing before a price is typed. A row with no next
 * payment has no date to give, and its new price isn't the current one:
 * nothing is said.
 */
export function priceNote(row: Renewal, amount: number): string {
  if (!amount) return "";
  const delta = (amount - row.line.amount) * (row.perYear / row.line.amount);
  if (!delta) return C.currentPrice;
  return row.next
    ? C.fromDate(
        formatDayMonth(row.next.date),
        formatMoney(Math.abs(delta)),
        delta > 0,
      )
    : "";
}

/**
 * _Déjà dans ton plan, 13,49 € le 15_; a bill with no due day names none
 * rather than _le 1er_.
 */
export function inPlanNote(bill: {
  amount: number;
  dueDay: number | null;
}): string {
  const amount = formatMoney(bill.amount);
  return C.inPlan(amount, bill.dueDay);
}

export function SubscriptionForm({
  open = true,
  view,
  target,
  close,
}: {
  /** Closed, it stays as it was until its sheet has left. */
  open?: boolean;
  view: Renewals;
  target: Id | "new";
  close: () => void;
}) {
  const row = view.rows.find((r) => r.line.id === target && !r.final);
  const [from] = useState(row?.line.amount ?? 0);
  const start = row ? rawFromCents(row.line.amount) : "";
  const { raw, entry, onKey } = useSheetAmount(start);
  const amount = rawCents(raw) ?? 0;
  const [name, setName] = useState("");
  const [yearly, annual] = useState(false);
  const [month, setMonth] = useState(Number(view.today.slice(5, 7)));
  const [day, setDay] = useState(15);
  const [missing, setMissing] = useState(false);
  const [leave, askLeave] = useState(false);
  const { save, busy, message } = useFutureSave();
  const body = useRef<HTMLDivElement>(null);
  // Escape asks before a typed amount or name is lost (like other forms).
  useDialogGuard(body, (raw !== start || name.trim() !== "") && !busy, () =>
    askLeave(true),
  );
  const match = knownBill(view, name);
  const delta = row ? amount - row.line.amount : 0;
  const miss = !amount ? C.missingAmount : !name.trim() ? C.missingName : "";
  const hint =
    missing && miss
      ? miss
      : amount
        ? yearly
          ? `${formatMoney(Math.round(amount / 12))} ${C.perMonthAverageAfter}`
          : C.perYear(formatMoney(amount * 12))
        : "";
  return (
    <ObjectSheet
      open={open}
      title={
        target === "new" ? C.newTitle : C.newPrice(withDe(row?.line.name ?? ""))
      }
      onClose={close}
    >
      <div ref={body} className="grid gap-3">
        <AmountEntry {...entry} />
        {row ? (
          <>
            <p aria-live="polite" className="text-object-detail text-pencil">
              <MoneyInText text={priceNote(row, amount)} />
            </p>
            <Button
              loading={busy}
              disabled={!amount || !delta}
              onClick={() =>
                save({ kind: "price", id: row.line.id, from, amount }, close)
              }
            >
              {C.changePrice}
            </Button>
          </>
        ) : target === "new" ? (
          <>
            <PickRows>
              <PickRow label={C.name}>
                <input
                  value={name}
                  autoComplete="off"
                  maxLength={28}
                  placeholder={C.namePlaceholder}
                  onChange={(e) => setName(e.target.value)}
                />
              </PickRow>
              {/* An existing bill joins rather than being made twice: the
                  rest of the form waits (the lock's .pk2 inert). */}
              <div
                inert={Boolean(match)}
                className={cx(
                  "transition-opacity duration-(--duration-effects-default) ease-(--easing-effects-default)",
                  match && "opacity-40",
                )}
              >
                <SegmentedButtons
                  plain
                  label={C.frequency}
                  value={yearly ? "year" : "month"}
                  onChange={(x) => annual(x === "year")}
                  options={[
                    { value: "month", label: C.monthly },
                    { value: "year", label: C.yearly },
                  ]}
                  className="my-3"
                />
                <PickRow label={C.day}>
                  <select
                    value={day}
                    onChange={(e) => setDay(Number(e.target.value))}
                  >
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={String(i + 1)} value={i + 1}>
                        {dayOrdinal(i + 1)}
                      </option>
                    ))}
                  </select>
                </PickRow>
                <Reveal show={yearly}>
                  <PickRow label={C.month}>
                    <select
                      value={month}
                      onChange={(e) => setMonth(Number(e.target.value))}
                    >
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={String(i + 1)} value={i + 1}>
                          {monthName(i + 1, "long")}
                        </option>
                      ))}
                    </select>
                  </PickRow>
                </Reveal>
              </div>
            </PickRows>
            <Reveal
              show
              fade
              swap={match ? "known" : "new"}
              className="grid gap-3"
            >
              {match ? (
                <>
                  <p className="text-object-detail text-pencil">
                    <MoneyInText text={inPlanNote(match)} />
                  </p>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      save({ kind: "attach", id: match.id }, close)
                    }
                  >
                    {C.addHere}
                  </Button>
                </>
              ) : (
                <>
                  <p
                    className="min-h-5 text-object-detail text-pencil"
                    role={missing && miss ? "alert" : undefined}
                  >
                    <MoneyInText text={hint} />
                  </p>
                  <Button
                    loading={busy}
                    onClick={() => {
                      if (miss) {
                        setMissing(true);
                        return;
                      }
                      save(
                        {
                          kind: "new",
                          name,
                          day,
                          amount,
                          annualMonth: yearly ? month : null,
                        },
                        close,
                      );
                    }}
                  >
                    {C.addToPlan}
                  </Button>
                </>
              )}
            </Reveal>
          </>
        ) : (
          <p>{SCREEN_COPY.unavailable}</p>
        )}
        <SaveError message={message} className="[--reveal-gap:--spacing(3)]" />
        <SheetKeypad onKey={onKey} />
      </div>
      <DiscardDialog
        open={leave}
        onContinue={() => askLeave(false)}
        onDiscard={() => {
          askLeave(false);
          close();
        }}
      />
    </ObjectSheet>
  );
}
