"use client";

import {
  type AccountSheetView,
  type IsoDate,
  OBJECTS_COPY,
  PACE_COPY,
  type PaceView,
  type RestBreakdown,
  type RestDetail,
  type RestRow,
  type TicketAction,
  type TicketView,
  ticketChoices,
} from "@pocket/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Chevron, Disclosure } from "@/ui/system/disclosure";
import { percent } from "./look";

export type SheetRow = {
  id: string;
  label: string;
  text: string;
  /** Planned: in pencil. */
  planned?: boolean;
  /** What is read instead of the two. */
  spoken?: string;
  /** The start or the end of the sum: bigger. */
  end?: boolean;
  /** Its amount is what the sheet is about (_Ton rythme_). */
  strong?: boolean;
  /** What it names, opened in this sheet's place. */
  onPress?: () => void;
};

/** A row that opens what it names: at rest it is the row it was. */
const OPENS = "state-layer focus-inset -mx-2 rounded-small px-2 text-start";

/**
 * Short rows that add up (pocket-objects § Sheet rows): a name, an amount,
 * a hairline. The first and the last are the start and the end.
 */
export function SheetRows({ rows }: { rows: readonly SheetRow[] }) {
  return (
    <ul className="divide-y divide-outline-variant text-body-large text-on-surface">
      {rows.map((row) => {
        const look = cx(
          "flex min-h-10 flex-wrap items-center justify-between gap-x-3 py-1",
          row.end && "font-semibold",
        );
        return row.onPress ? (
          <li key={row.id} className="flex">
            <button
              type="button"
              aria-haspopup="dialog"
              className={cx(look, OPENS, "flex-1")}
              onClick={row.onPress}
            >
              <RowWords row={row} />
            </button>
          </li>
        ) : (
          <li key={row.id} className={look}>
            <RowWords row={row} />
          </li>
        );
      })}
    </ul>
  );
}

function RowWords({ row }: { row: SheetRow }) {
  return (
    <>
      {row.spoken ? <span className="sr-only">{row.spoken}</span> : null}
      <span
        aria-hidden={row.spoken ? true : undefined}
        className="min-w-0 wrap-anywhere"
      >
        {row.label}
      </span>
      <span
        aria-hidden={row.spoken ? true : undefined}
        className={cx(
          "ms-auto",
          row.end && "text-title-large/7.5 font-black",
          row.strong && "font-bold",
          row.planned ? "num-pencil text-pencil" : "num-ink",
        )}
      >
        {row.text}
      </span>
    </>
  );
}

/** A sheet's buttons, centred under its rows. */
export function SheetActions({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap items-start justify-center gap-2">
      {children}
    </div>
  );
}

const NOTE = "text-object-detail/5 text-pencil";

/** Where a detail of _D’où vient ton reste_ leads; null: nowhere. */
type RestHref = (detail: RestDetail) => string | null;

/** _D’où vient ton reste_: each row opens on what it is made of, which opens in turn. */
export function RestSheet({
  view,
  hrefOf,
  onLeave,
}: {
  view: RestBreakdown;
  hrefOf?: RestHref;
  /** A detail was followed: the sheet closes before the page changes. */
  onLeave?: () => void;
}) {
  const short = view.total.amount < 0;
  return (
    <div className="text-body-large text-on-surface">
      {view.rows.map((row) => (
        <RestDetails
          key={row.key}
          row={row}
          hrefOf={hrefOf}
          onLeave={onLeave}
        />
      ))}
      <p className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 font-semibold">
        <span className="sr-only">{view.total.spoken}</span>
        <span aria-hidden>{view.total.label}</span>
        <span
          aria-hidden
          className={cx(
            "ms-auto text-amount-level font-[650] num-ink",
            !short &&
              "rounded-small bg-hero-swipe px-2.5 py-0.75 text-on-hero-swipe",
          )}
        >
          {view.total.text}
        </span>
      </p>
      <p className={cx(NOTE, "mt-2")}>{view.note}</p>
    </div>
  );
}

function RestDetails({
  row,
  hrefOf,
  onLeave,
}: {
  row: RestRow;
  hrefOf?: RestHref;
  onLeave?: () => void;
}) {
  const amount = (planned: boolean) =>
    cx("ms-auto", planned ? "num-pencil text-pencil" : "num-ink");
  return (
    <Disclosure
      className="border-b border-outline-variant"
      summaryClassName="flex-wrap gap-y-0"
      summary={
        <>
          <Chevron className="text-pencil" />
          <span className="sr-only">{row.spoken}</span>
          <span aria-hidden className="min-w-0 wrap-anywhere">
            {row.label}
          </span>
          <span
            aria-hidden
            className={cx("font-semibold", amount(row.planned))}
          >
            {row.text}
          </span>
        </>
      }
    >
      <ul className="pb-1.5 ps-6.5 text-object-label-loose/6 text-pencil">
        {row.details.map((d) => {
          const href = hrefOf?.(d) ?? null;
          const look = "flex flex-wrap justify-between gap-x-3";
          const words = (
            <>
              <span className="sr-only">{d.spoken}</span>
              <span aria-hidden className="min-w-0 wrap-anywhere">
                {d.label}
              </span>
              <span aria-hidden className={amount(d.planned)}>
                {d.text}
              </span>
            </>
          );
          return (
            <li
              key={d.transactionId ?? `${d.lineId}-${d.label}-${d.amount}`}
              className={cx("pb-2", href === null && look)}
            >
              {href === null ? (
                words
              ) : (
                <Link href={href} className={cx(look, OPENS)} onClick={onLeave}>
                  {words}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </Disclosure>
  );
}

/** _Ton rythme_: the two figures with their days, then what would be left. */
export function PaceSheet({ view, end }: { view: PaceView; end: IsoDate }) {
  return (
    <div className="text-on-surface">
      <p className={cx(NOTE, "mb-2.5")}>{PACE_COPY.note}</p>
      <SheetRows
        rows={[
          { id: "day", label: view.dayLabel, text: view.day, strong: true },
          ...(view.week !== null && view.weekLabel !== null
            ? [
                {
                  id: "week",
                  label: view.weekLabel,
                  text: view.week,
                  strong: true,
                },
              ]
            : []),
        ]}
      />
      <h3 className="mt-4.5 mb-1 text-title-medium">{PACE_COPY.leftOn(end)}</h3>
      <ul className="@container/pace text-object-label-loose/6">
        {view.rows.map((row) => (
          <li
            key={row.rate}
            className="grid min-h-10 grid-cols-[1fr_auto] items-center gap-x-2.5 @min-object-sm/pace:grid-cols-[5.75rem_minmax(0,1fr)_5rem]"
          >
            <span className="sr-only">{row.spoken}</span>
            <span aria-hidden className="num-ink">
              {row.label}
            </span>
            <span
              aria-hidden
              className="h-5 rounded-extra-small bg-surface-container-high @max-object-sm/pace:order-last @max-object-sm/pace:col-span-2"
            >
              <span
                className={cx(
                  "block h-full rounded-extra-small bg-hero-swipe",
                  row.level > 0 && "min-w-2",
                )}
                style={{ inlineSize: percent(row.level) }}
              />
            </span>
            <span
              aria-hidden
              className="text-end font-semibold num-pencil text-pencil"
            >
              {row.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** An account: today, what is still to come, the end. */
export function AccountSheet({
  view,
  opens,
  onOperations,
}: {
  view: AccountSheetView;
  /** What a press on the row `id` does; undefined: it only says. */
  opens?: (id: string) => (() => void) | undefined;
  onOperations: () => void;
}) {
  const last = view.rows.length - 1;
  return (
    <>
      <SheetRows
        rows={view.rows.map((row, i) => ({
          ...row,
          end: i === 0 || i === last,
          onPress: opens?.(row.id),
        }))}
      />
      {view.belowZero ? (
        <p className="mt-1 text-object-label-loose font-medium text-on-surface">
          {view.belowZero}
        </p>
      ) : null}
      <SheetActions>
        <Button size="object" variant="tonal" onClick={onOperations}>
          {OBJECTS_COPY.operations}
        </Button>
      </SheetActions>
    </>
  );
}

/** A payment to come: its day and amount, its account, its choices. */
export function PaymentSheet({
  ticket,
  onChoose,
}: {
  ticket: TicketView;
  onChoose: (choice: TicketAction) => void;
}) {
  const { day, account } = ticket.sheet;
  const choices = ticketChoices(ticket);
  return (
    <>
      <ul className="divide-y divide-outline-variant text-body-large text-on-surface">
        <li className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 py-1 font-semibold">
          <span>{day}</span>
          <span className="ms-auto text-title-large/7.5 font-black num-pencil text-pencil">
            {ticket.amount}
          </span>
        </li>
        <li className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 py-1">
          {account ? <span>{account}</span> : null}
          <span className="ms-auto">{ticket.status}</span>
        </li>
      </ul>
      <SheetActions>
        {choices.map((choice, i) => (
          <Button
            key={choice.kind}
            size="object"
            variant={i === 0 ? "tonal" : "text"}
            onClick={() => onChoose(choice)}
          >
            {choice.label}
          </Button>
        ))}
      </SheetActions>
    </>
  );
}

/** One closing sentence, for what the rows can't say. */
export function SheetNote({ text }: { text: string }) {
  return (
    <p className={cx(NOTE, "mt-2")}>
      <MoneyInText text={text} />
    </p>
  );
}
