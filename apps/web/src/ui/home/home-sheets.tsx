"use client";

import {
  type AccountSheetView,
  accountRowOpens,
  type DiscoverySlip,
  type DueItem,
  dueDestinationError,
  type HomeSlip,
  type Id,
  type Line,
  type MonthKey,
  OBJECTS_COPY,
  PACE_COPY,
  type PendingTransfer,
  type RestDetail,
  realAmountTitle,
  restOpens,
  type SlipChoice,
  slipChoices,
  type TicketAction,
  type TicketView,
  transferAmountSheet,
} from "@pocket/shared";
import { lineActivityHref } from "@/ui/activity/links";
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
import { AmountForm } from "@/ui/objects/amount-form";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import type { Sheet } from "@/ui/system/use-sheet";
import { BillSheet } from "./bill-sheet";
import { CoverSheet } from "./cover-sheet";
import type { HomeMonth } from "./home-data";
import { type CoverView, operationHref } from "./home-view";
import type { useHomeWrites } from "./use-home-writes";

export { type Sheet, useSheet } from "@/ui/system/use-sheet";

/** What waits on Home: what there is to do, then a discovery slip. */
export type WaitingSlip = HomeSlip | DiscoverySlip;

/** What a press opens to read: its name is the thing pressed. */
export type ReadSheet =
  | { kind: "rest" | "pace" | "todo" }
  | { kind: "account"; id: Id; view: AccountSheetView }
  | { kind: "ticket"; ticket: TicketView }
  | { kind: "slip"; slip: WaitingSlip };

/** What asks for something before it saves; it may open over _À faire_. */
export type AskSheet =
  | { kind: "bill"; item: DueItem }
  | { kind: "cover"; view: CoverView }
  | { kind: "amount"; transfer: PendingTransfer; slip: HomeSlip };

/** What is saved from _À faire_ with an _Annuler_: the list would cover it. */
const undone = (slip: WaitingSlip) =>
  slip.action.kind === "validate" ||
  slip.action.kind === "cover" ||
  slip.action.kind === "transfer";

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

function askTitle(sheet: AskSheet | null): string {
  switch (sheet?.kind) {
    case "bill":
      return realAmountTitle(sheet.item.kind);
    case "cover":
      return sheet.view.title;
    case "amount":
      return transferAmountSheet(sheet.slip, sheet.transfer.amount).title;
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
  onListSaved,
  onAskClosed,
  onAccount,
  onTicket,
  onSlip,
  onReadSlip,
  onSaved,
}: {
  data: HomeMonth;
  slips: readonly WaitingSlip[];
  read: Sheet<ReadSheet>;
  ask: Sheet<AskSheet>;
  writes: ReturnType<typeof useHomeWrites>;
  act: SlipAct<WaitingSlip>;
  asks: (slip: WaitingSlip) => boolean;
  onReadClosed: () => void;
  /** What can be undone was saved from _À faire_: it closes. */
  onListSaved: () => void;
  /** It has left, saved or not. */
  onAskClosed: () => void;
  onAccount: (id: Id) => void;
  onTicket: (ticket: TicketView, choice: TicketAction) => void;
  onSlip: (slip: WaitingSlip, choice: SlipChoice) => void;
  /** A slip's title pressed in the list. */
  onReadSlip: (slip: WaitingSlip) => void;
  /** What it asked for is in the store. */
  onSaved: () => void;
}) {
  const reading = read.shown;
  const asking = ask.shown;
  const line =
    asking?.kind === "bill"
      ? data.lines.find((l) => l.id === asking.item.lineId)
      : undefined;
  /** What the second sheet writes: it may be closed, or another one, by then. */
  const save = async (write: () => Promise<void>) => {
    const { round } = ask;
    try {
      await write();
    } catch (error) {
      // There is no sheet left to say it.
      if (!ask.isOpen(round)) writes.say(error);
      throw error;
    }
    if (ask.isOpen(round)) onSaved();
  };
  /** A line shows in its account's own month. */
  const restHref = (detail: RestDetail) => {
    const opens = restOpens(detail);
    if (opens === null) return null;
    const { month } = data.info;
    if (opens.kind === "transaction") return operationHref(opens.id, month);
    const row = data.summary.lines.find((l) => l.lineId === opens.id);
    return lineActivityHref(opens.id, row?.month ?? month);
  };
  /** An account's payment, in its own sheet: what is on screen, as it is now. */
  const accountRow = (id: string) => {
    const opens = accountRowOpens(id, data.objects.tickets, slips);
    if (opens?.kind === "ticket") {
      const ticket = data.objects.tickets?.days
        .flatMap((day) => day.tickets)
        .find((t) => t.id === opens.id);
      return ticket && (() => read.show({ kind: "ticket", ticket }));
    }
    const slip = opens && slips.find((s) => s.id === opens.id);
    return slip ? () => read.show({ kind: "slip", slip }) : undefined;
  };
  const actInList: SlipAct<WaitingSlip> = (slip) => {
    const { round } = read;
    return act(slip)?.then((saved) => {
      if (saved && undone(slip) && read.isOpen(round)) onListSaved();
      return saved;
    });
  };
  return (
    <>
      <ObjectSheet
        open={read.open}
        onClose={onReadClosed}
        title={readTitle(reading, data)}
      >
        {reading?.kind === "rest" && data.breakdown ? (
          <RestSheet
            key={read.round}
            view={data.breakdown}
            hrefOf={restHref}
            onLeave={onReadClosed}
          />
        ) : null}
        {reading?.kind === "pace" && data.pace ? (
          <PaceSheet view={data.pace} end={data.info.range.end} />
        ) : null}
        {reading?.kind === "account" ? (
          <AccountSheet
            view={reading.view}
            opens={accountRow}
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
            choices={
              reading.slip.key === "discovery"
                ? undefined
                : slipChoices(reading.slip as HomeSlip)
            }
            onChoose={(choice) => onSlip(reading.slip, choice)}
          />
        ) : null}
        {reading?.kind === "todo" ? (
          <SlipList
            key={read.round}
            slips={slips}
            onAct={actInList}
            asks={asks}
            onMore={onReadSlip}
          />
        ) : null}
      </ObjectSheet>
      <ObjectSheet
        open={ask.open}
        onClose={onAskClosed}
        title={askTitle(asking)}
      >
        {asking?.kind === "bill" && line ? (
          <BillSheet
            key={ask.round}
            item={asking.item}
            current={data.currentDue(asking.item)}
            line={line}
            destinationError={dueDestinationError(
              line,
              data.pots,
              data.allAccounts,
            )}
            pot={data.potsLeft.find((p) => p.id === line.paidFromPotId) ?? null}
            today={data.today}
            rules={data.rules}
            accounts={data.payers}
            defaultAccountId={data.defaultAccountId}
            onSave={(real) => save(() => writes.validate(asking.item, real))}
          />
        ) : null}
        {asking?.kind === "amount" ? (
          <AmountForm
            key={ask.round}
            view={transferAmountSheet(asking.slip, asking.transfer.amount)}
            amount={asking.transfer.amount}
            onSave={(amount) =>
              save(() => writes.transferAmount(asking.transfer, amount))
            }
          />
        ) : null}
        {asking?.kind === "cover" ? (
          <CoverSheet
            key={ask.round}
            view={asking.view}
            onTake={(row, moveId) =>
              save(() => writes.takeFrom(asking.view, row, moveId))
            }
          />
        ) : null}
      </ObjectSheet>
    </>
  );
}

const loadLineSheets = () => import("@/ui/activity/line-sheets");

/** A payment's own month, to change alone: Activité's dialog, on its line. */
export type MonthSheet = { line: Line; month: MonthKey };

/**
 * _Changer pour ce mois seulement_ from an automatic payment's sheet. Fetched
 * as that sheet opens (`soon`), so no first load waits for it; if it doesn't
 * come, it says so, and the next press asks again.
 */
export function MonthAmountDialog({
  sheet,
  soon,
  today,
  onFailed,
}: {
  sheet: Sheet<MonthSheet>;
  soon: boolean;
  today: HomeMonth["today"];
  onFailed: (error: unknown) => void;
}) {
  return soon || sheet.shown ? (
    <LoadedMonthDialog sheet={sheet} today={today} onFailed={onFailed} />
  ) : null;
}

function LoadedMonthDialog({
  sheet,
  today,
  onFailed,
}: {
  sheet: Sheet<MonthSheet>;
  today: HomeMonth["today"];
  onFailed: (error: unknown) => void;
}) {
  const { shown } = sheet;
  const part = useLoaded(loadLineSheets, sheet.round, (error) => {
    // Asked for ahead of the press, its failure is nobody's news.
    if (sheet.close()) onFailed(error);
  });
  if (!part || !shown) return null;
  return (
    <part.LineSheets
      ask={sheet.open ? { kind: "overrideMonth", month: shown.month } : null}
      line={shown.line}
      month={shown.month}
      today={today}
      onClose={sheet.close}
    />
  );
}
