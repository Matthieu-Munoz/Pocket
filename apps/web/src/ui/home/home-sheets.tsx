"use client";

import {
  type AccountSheetView,
  type DueItem,
  type HomeSlip,
  type Id,
  OBJECTS_COPY,
  PACE_COPY,
  type SlipChoice,
  type TicketChoice,
  type TicketView,
} from "@pocket/shared";
import { useCallback, useRef, useState } from "react";
import {
  AccountSheet,
  ObjectSheet,
  PaceSheet,
  PaymentSheet,
  RestSheet,
  type SlipAct,
  SlipDetail,
  SlipList,
} from "@/ui/objects";
import { BillSheet } from "./bill-sheet";
import { CoverSheet } from "./cover-sheet";
import { realAmountTitle } from "./home-copy";
import type { HomeMonth } from "./home-data";
import type { CoverView } from "./home-view";
import type { RealAmount, useHomeWrites } from "./use-home-writes";

/** A sheet that keeps what it shows until it has left. */
export function useSheet<T>() {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<{ what: T; round: number } | null>(null);
  // Read in handlers: a second tap while it leaves finds it closed.
  const live = useRef(false);
  const show = useCallback((what: T) => {
    live.current = true;
    setShown((was) => ({ what, round: (was?.round ?? 0) + 1 }));
    setOpen(true);
  }, []);
  /** Whether it was open. */
  const close = useCallback(() => {
    const was = live.current;
    live.current = false;
    setOpen(false);
    return was;
  }, []);
  const isOpen = useCallback(() => live.current, []);
  return {
    open,
    shown: shown?.what ?? null,
    /** New at each opening: a form starts again. */
    round: shown?.round ?? 0,
    show,
    close,
    isOpen,
  };
}
export type Sheet<T> = ReturnType<typeof useSheet<T>>;

/** What a press opens to read: its name is the thing pressed. */
export type ReadSheet =
  | { kind: "rest" | "pace" | "todo" }
  | { kind: "account"; id: Id; view: AccountSheetView }
  | { kind: "ticket"; ticket: TicketView }
  | { kind: "slip"; slip: HomeSlip };

/** What asks for something before it saves; it may open over _À faire_. */
export type AskSheet =
  | { kind: "bill"; item: DueItem }
  | { kind: "cover"; view: CoverView };

function readTitle(sheet: ReadSheet | null, data: HomeMonth): string {
  switch (sheet?.kind) {
    case "rest":
      return data.breakdown?.title ?? "";
    case "pace":
      return PACE_COPY.title;
    case "todo":
      return OBJECTS_COPY.toDo;
    case "account":
      return sheet.view.title;
    case "ticket":
      return sheet.ticket.sheet.title;
    case "slip":
      return sheet.slip.title;
    default:
      return "";
  }
}

export function HomeSheets({
  data,
  slips,
  read,
  ask,
  writes,
  act,
  asks,
  onReadClosed,
  onAskClosed,
  onAccount,
  onTicket,
  onSlip,
  onSaved,
}: {
  data: HomeMonth;
  slips: readonly HomeSlip[];
  read: Sheet<ReadSheet>;
  ask: Sheet<AskSheet>;
  writes: ReturnType<typeof useHomeWrites>;
  act: SlipAct<HomeSlip>;
  asks: (slip: HomeSlip) => boolean;
  onReadClosed: () => void;
  /** It has left, saved or not. */
  onAskClosed: () => void;
  onAccount: (id: Id) => void;
  onTicket: (ticket: TicketView, choice: TicketChoice) => void;
  onSlip: (slip: HomeSlip, choice: SlipChoice) => void;
  /** What it asked for is in the store. */
  onSaved: () => void;
}) {
  const reading = read.shown;
  const asking = ask.shown;
  const line =
    asking?.kind === "bill"
      ? data.lines.find((l) => l.id === asking.item.lineId)
      : undefined;
  const saveBill = async (item: DueItem, real: RealAmount) => {
    try {
      await writes.validate(item, real);
    } catch (error) {
      // Closed while it saved: there is no sheet left to say it.
      if (!ask.isOpen()) writes.say(error);
      throw error;
    }
    onSaved();
  };
  return (
    <>
      <ObjectSheet
        open={read.open}
        onClose={onReadClosed}
        title={readTitle(reading, data)}
      >
        {reading?.kind === "rest" && data.breakdown ? (
          <RestSheet key={read.round} view={data.breakdown} />
        ) : null}
        {reading?.kind === "pace" && data.pace ? (
          <PaceSheet view={data.pace} end={data.info.range.end} />
        ) : null}
        {reading?.kind === "account" ? (
          <AccountSheet
            view={reading.view}
            onOperations={() => onAccount(reading.id)}
          />
        ) : null}
        {reading?.kind === "ticket" ? (
          <PaymentSheet
            ticket={reading.ticket}
            onChoose={(choice) => onTicket(reading.ticket, choice)}
          />
        ) : null}
        {reading?.kind === "slip" ? (
          <SlipDetail
            slip={reading.slip}
            onChoose={(choice) => onSlip(reading.slip, choice)}
          />
        ) : null}
        {reading?.kind === "todo" ? (
          <SlipList key={read.round} slips={slips} onAct={act} asks={asks} />
        ) : null}
      </ObjectSheet>
      <ObjectSheet
        open={ask.open}
        onClose={onAskClosed}
        title={
          asking?.kind === "bill"
            ? realAmountTitle(asking.item.kind)
            : (asking?.view.title ?? "")
        }
      >
        {asking?.kind === "bill" && line ? (
          <BillSheet
            key={ask.round}
            item={asking.item}
            line={line}
            pot={data.potsLeft.find((p) => p.id === line.paidFromPotId) ?? null}
            today={data.today}
            rules={data.rules}
            accounts={data.payers}
            defaultAccountId={data.defaultAccountId}
            onSave={(real) => saveBill(asking.item, real)}
          />
        ) : null}
        {asking?.kind === "cover" ? (
          <CoverSheet
            key={ask.round}
            view={asking.view}
            onTake={writes.takeFrom}
            onTaken={onSaved}
          />
        ) : null}
      </ObjectSheet>
    </>
  );
}
