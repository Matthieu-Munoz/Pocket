"use client";

import {
  type BarAction,
  HERO_MOVE,
  HOME_COPY,
  type HomeSlip,
  type Id,
  OBJECTS_COPY,
  type SlipChoice,
  slipsView,
  type TicketAction,
  type TicketView,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import { accountHref, potHref } from "@/ui/accounts/accounts-view";
import { lineActivityHref, unplannedActivityHref } from "@/ui/activity/links";
import { afterCloseHref } from "@/ui/activity/query";
import { HomeHeader } from "@/ui/bars/month-header";
import { checkInBannerTarget } from "@/ui/checkin/checkin-view";
import { closeHref } from "@/ui/close/close-view";
import {
  AccountPath,
  FigureButton,
  FilledPockets,
  LevelCards,
  PaceRow,
  Pocket,
  PocketAccountRows,
  type PocketPage,
  SlipStack,
  SpendingBars,
  Tickets,
} from "@/ui/objects";
import { MONTH_COLUMN } from "@/ui/objects/page-column";
import { planLineHref } from "@/ui/pocket/budget-rows";
import { EmptyState } from "@/ui/pocket/empty-state";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { takeRestarted } from "@/ui/pocket/restarted";
import { useOpenSyncSheet } from "@/ui/pocket/sync-sheet-host";
import { useSyncRetry } from "@/ui/pocket/use-sync-retry";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { BAR_ICON_END } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { sharedAxis } from "@/ui/system/shared-axis";
import { useShownMark } from "@/ui/system/use-shown-mark";
import type { HomeMonth } from "./home-data";
import { useHomeDevice } from "./home-device";
import {
  type AskSheet,
  HomeSheets,
  MonthAmountDialog,
  type MonthSheet,
  type ReadSheet,
  useSheet,
} from "./home-sheets";
import {
  coverView,
  heroVoice,
  heroVoiceStart,
  homeHref,
  operationHref,
} from "./home-view";
import { useHomeWrites } from "./use-home-writes";

/** A section (pocket-objects § Home's sections): its title, and a word beside it. */
function Section({
  title,
  note,
  className,
  children,
}: {
  title: string;
  /** _au 4 janvier_, in pencil. */
  note?: string | null;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cx("mt-5.5 expanded:mt-6", className)}
    >
      <div className="mb-0.5 flex min-h-10 flex-wrap items-center justify-between gap-x-3">
        <h2
          id={id}
          className="text-object-section-title text-on-surface [font-variation-settings:var(--text-object-section-title--font-variation-settings)]"
        >
          {title}
        </h2>
        {note ? (
          <span className="text-body-medium text-pencil [font-variation-settings:var(--pencil-font-variation-settings)]">
            {note}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

const asks = (slip: HomeSlip) =>
  slip.action.kind === "validate" || slip.action.kind === "cover";
const isTip = (slip: HomeSlip) => slip.key === "tip";

/**
 * Home (home.md): the pocket and its slips, then the month's spending lines;
 * this month also has what is coming and the accounts, under them on a phone
 * and beside them from 840. Every part draws a view from @pocket/shared; what
 * they open is in `HomeSheets`, what they write in `useHomeWrites`.
 */
export function HomeScreen({ data }: { data: HomeMonth }) {
  const { objects, summary, info, current, monthKind: kind } = data;
  const month = info.month;
  const router = useRouter();
  const figure = useRef<HTMLButtonElement>(null);
  // Another month comes in from its side; browser back shows it at once.
  const content = useRef<HTMLDivElement>(null);
  const last = useRef(month);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows, or shows again
  useLayoutEffect(() => {
    last.current = month;
  }, []);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = month;
    if (content.current && before !== month)
      sharedAxis(content.current, month > before ? 1 : -1);
  }, [month]);

  // The figure says itself once, after the person's own change.
  const spoken = objects.figure.announced;
  const [voice, hear] = useReducer(heroVoice, heroVoiceStart(month, spoken));
  const onChanged = () => hear({ kind: "changed" });
  const onUnchanged = () => hear({ kind: "answered" });
  useEffect(() => {
    if (ownChangeNow()) hear({ kind: "changed" });
    hear({ kind: "shown", month, text: spoken });
  }, [month, spoken]);
  // Each reading (a new `summary`), after `shown` above has seen it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: fires per answer
  useEffect(() => {
    hear({ kind: "answered" });
  }, [summary]);

  const writes = useHomeWrites(data, { onChanged, onUnchanged });
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as Home opens
  useEffect(() => {
    if (takeRestarted()) writes.sayRestarted();
  }, []);

  // ---- what waits ----

  const { device, tipSeen, putOff } = useHomeDevice(month);
  // One object per slip and per reading: a slip saved stays away until the
  // list is read again (`stillDone`).
  const slips = useMemo(
    () => slipsView({ ...objects.slips, ...device }).all,
    [objects.slips, device],
  );
  const read = useSheet<ReadSheet>();
  const { open: readOpen, shown: reading, close: closeRead } = read;
  const ask = useSheet<AskSheet>();
  const change = useSheet<MonthSheet>();
  const { open: changing, close: closeChange } = change;
  // Who waits for what the second sheet asks: `true` once saved, `false`
  // when it was closed.
  const answer = useRef<((saved: boolean) => void) | null>(null);
  const answered = (saved: boolean) => {
    answer.current?.(saved);
    answer.current = null;
    ask.close();
  };
  // Both months are the route `/`: Back, or another month, changes what is
  // under an open sheet without leaving the screen. It goes with its month.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per month left
  useEffect(
    () => () => {
      closeRead();
      closeChange();
      answered(false);
    },
    [month],
  );
  const askFor = (sheet: AskSheet) =>
    new Promise<boolean>((resolve) => {
      answer.current = resolve;
      ask.show(sheet);
    });
  const cover = (key: string): Promise<boolean> | undefined => {
    const offer = data.moves[key];
    return offer && askFor({ kind: "cover", view: coverView(offer, data) });
  };
  const validate = (id: Id, of: string): Promise<boolean> | undefined => {
    const item = summary.due.find((d) => d.lineId === id && d.month === of);
    return item && askFor({ kind: "bill", item });
  };
  const transferOf = (id: Id) =>
    data.pendingTransfers.find((transfer) => transfer.id === id);

  /** Out of a sheet: closed first, so Back finds Home without it. */
  const leave = (href: string) => {
    closeRead();
    router.push(href);
  };

  const retrySync = useSyncRetry();
  const openSync = useOpenSyncSheet();
  /** What a slip opens to read: its own sheet, or the sync's. */
  const readSlip = (slip: HomeSlip) => {
    if (slip.more?.opens !== "unsent") {
      read.show({ kind: "slip", slip });
      return;
    }
    read.close();
    openSync?.();
  };

  const act = (slip: HomeSlip): Promise<boolean> | undefined => {
    const { action } = slip;
    switch (action.kind) {
      case "validate":
        return validate(action.lineId, action.month);
      case "cover":
        return cover(HERO_MOVE);
      case "retry":
        return retrySync().then((sent) => {
          if (!sent) throw new Error("sync: still failed");
          return true;
        });
      case "tip":
        tipSeen(action.tip);
        return Promise.resolve(true);
      case "transfer": {
        const transfer = transferOf(action.id);
        return transfer && writes.transferDone(transfer).then(() => true);
      }
      case "restart":
        leave("/setup/already");
        break;
      case "close":
        leave(closeHref(action.month));
        break;
      case "note":
        leave(`/add?line=${action.lineId}`);
        break;
      case "renewal":
        leave(`/subscriptions?open=${action.lineId}`);
        break;
      case "checkIn":
        leave(checkInBannerTarget(action.week).href);
        break;
    }
    return undefined;
  };

  // Saved from _À faire_, or the last one gone from it: the list closes, for
  // _Annuler_ to be in reach, and the focus goes to the figure: what opened
  // the list may leave with what was saved.
  const emptied = readOpen && reading?.kind === "todo" && slips.length === 0;
  const toFigure = useRef(false);
  const closeList = useCallback(() => {
    toFigure.current = true;
    closeRead();
  }, [closeRead]);
  useEffect(() => {
    if (emptied) closeList();
  }, [emptied, closeList]);
  // A closing sheet gives the focus back to what opened it (its own effect
  // runs before this one); gone with what was saved, the figure takes it.
  // Once per closing: Home shown again runs this too, and stays as it was.
  const closing = useRef(false);
  useEffect(() => {
    if (readOpen || ask.open || changing) {
      closing.current = true;
      return;
    }
    if (!closing.current) return;
    closing.current = false;
    const lost = document.activeElement === document.body;
    if (toFigure.current || lost) figure.current?.focus();
    toFigure.current = false;
  }, [readOpen, ask.open, changing]);
  // Left with one open, Home has no focus to give when it is shown again.
  useEffect(
    () => () => {
      closing.current = false;
    },
    [],
  );

  const quietly = (write: Promise<unknown>) => void write.catch(writes.say);

  const onTicket = (ticket: TicketView, choice: TicketAction) => {
    if (!read.close()) return;
    const { lineId, month: of } = ticket;
    if (choice.kind === "edit") router.push(planLineHref(lineId, of, current));
    else if (choice.kind === "thisMonth") {
      const line = data.lines.find((l) => l.id === lineId);
      if (line) change.show({ line, month: of });
    } else if (choice.kind === "skip")
      quietly(writes.skip({ lineId, month: of }));
    else void validate(lineId, of);
  };
  const onSlip = (slip: HomeSlip, choice: SlipChoice) => {
    if (!read.close()) return;
    const { action } = slip;
    if (choice.kind === "later")
      writes.later(choice.label, putOff(slip.id, choice.forGood === true));
    else if (action.kind === "validate") {
      const { lineId, month: of } = action;
      if (choice.kind === "edit")
        router.push(planLineHref(lineId, of, current));
      else quietly(writes.skip({ lineId, month: of }));
    } else if (action.kind === "note") {
      const { lineId, month: of } = action;
      quietly(
        choice.kind === "move"
          ? writes.postpone(lineId, of)
          : writes.leaveOut(lineId, of),
      );
    } else if (action.kind === "transfer") {
      const transfer = transferOf(action.id);
      if (!transfer) return;
      if (choice.kind === "amount")
        ask.show({ kind: "amount", transfer, slip });
      else
        quietly(
          writes.transferIgnore(transfer, data.ignored[transfer.id] ?? ""),
        );
    }
  };
  const onBar = (id: Id, action: BarAction) => {
    if (action.kind === "cover") void cover(id);
    else if (action.kind === "add") router.push(`/add?line=${id}`);
    else {
      const of = summary.lines.find((p) => p.lineId === id)?.month ?? month;
      if (action.kind === "postpone") quietly(writes.postpone(id, of));
      else if (action.kind === "skip") quietly(writes.leaveOut(id, of));
      else router.push(lineActivityHref(id, of));
    }
  };
  const openAccount = (id: Id) => {
    const view = objects.accounts?.sheets[id];
    if (view) read.show({ kind: "account", id, view });
  };

  // ---- render ----

  const { accounts, tickets, pots, lines } = objects;
  const { pace, opens } = objects.figure;
  const pages: PocketPage[] = [
    {
      id: "rest",
      name: objects.figure.label,
      content: (
        <>
          <FigureButton
            view={objects.figure}
            month={month}
            lateHref={afterCloseHref(month)}
            answer={summary}
            announcement={voice.said}
            buttonRef={figure}
            onOpen={
              opens === "close"
                ? () => router.push(closeHref(month))
                : () => read.show({ kind: "rest" })
            }
          />
          {pace ? (
            <PaceRow
              view={pace}
              onOpen={
                kind === "current"
                  ? () => read.show({ kind: "pace" })
                  : undefined
              }
            />
          ) : null}
        </>
      ),
    },
  ];
  if (accounts)
    pages.push({
      id: "accounts",
      name: OBJECTS_COPY.accounts,
      content: (
        <PocketAccountRows
          rows={accounts.rows}
          note={accounts.rowsNote}
          onOpen={openAccount}
        />
      ),
    });
  const aside = tickets !== null || accounts !== null || pots !== null;

  return (
    <div className={cx(MONTH_COLUMN, "medium:pb-12")}>
      <HomeHeader
        nav={{
          month,
          current,
          today: data.today,
          rules: data.rules,
          min: data.months[0]?.month ?? month,
          max: data.months.at(-1)?.month ?? month,
          closed: info.status === "closed",
          closedMonths: data.months
            .filter((m) => m.status === "closed")
            .map((m) => m.month),
          hrefFor: (m) => homeHref(m, current),
        }}
        actions={
          <IconButton
            icon="settings"
            label="Réglages"
            href="/settings"
            className={cx(BAR_ICON_END, "medium:hidden")}
          />
        }
      />

      <div
        ref={content}
        className={cx(
          // Below expanded the column's whole width, as the header (the
          // lock caps .one at 540px only in .wide); from expanded one column
          // keeps Home's own measure at the column's start, or two.
          aside
            ? "expanded:grid expanded:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] expanded:gap-x-11"
            : "expanded:max-w-135",
        )}
      >
        <div className="min-w-0">
          <Pocket
            look={
              kind === "current"
                ? "current"
                : kind === "future"
                  ? "future"
                  : "past"
            }
            slips={
              <SlipStack
                slips={slips}
                onAct={act}
                asks={asks}
                tall={isTip}
                onMore={readSlip}
                onAll={() => read.show({ kind: "todo" })}
                focusNext={figure}
              />
            }
            pages={pages}
          />

          <Section title={OBJECTS_COPY.lines}>
            {lines.bars.length === 0 ? (
              <EmptyState
                variant="section"
                title={OBJECTS_COPY.noLines}
                className="mb-2"
                action={
                  <Button
                    flush="start"
                    variant="text"
                    icon="add"
                    href="/plan?line=new"
                  >
                    {OBJECTS_COPY.addLine}
                  </Button>
                }
              />
            ) : null}
            <SpendingBars
              // Another month has its own bars: none of them starts open.
              key={month}
              bars={lines.bars}
              unplanned={lines.unplanned}
              onAction={onBar}
              onUnplanned={() => router.push(unplannedActivityHref(month))}
              operationHref={(id) => operationHref(id, month)}
              reveal
            />
          </Section>
        </div>

        {aside ? (
          <div className="min-w-0 expanded:[&>section:first-child]:-mt-1.5">
            {tickets ? (
              <Section title={OBJECTS_COPY.upcoming}>
                <Tickets
                  view={tickets}
                  allHref="/ahead"
                  onOpen={(ticket) => read.show({ kind: "ticket", ticket })}
                />
              </Section>
            ) : null}
            {accounts || pots ? (
              <Section
                title={OBJECTS_COPY.accounts}
                note={accounts?.sectionNote}
              >
                {accounts ? (
                  <div className="flex flex-col gap-(--spacing-object-gap)">
                    <AccountPath
                      view={accounts.path}
                      onOpen={() => openAccount(accounts.path.id)}
                    />
                    {accounts.cards.length > 0 ? (
                      <LevelCards cards={accounts.cards} onOpen={openAccount} />
                    ) : null}
                  </div>
                ) : null}
                {pots ? (
                  <div className={accounts ? "mt-5" : undefined}>
                    <FilledPockets
                      pots={pots.pots}
                      all={pots.all}
                      allHref="/accounts"
                      hrefOf={(pot) => potHref(pot.id)}
                    />
                  </div>
                ) : null}
              </Section>
            ) : null}
          </div>
        ) : null}
      </div>

      <HomeSheets
        data={data}
        slips={slips}
        read={read}
        ask={ask}
        writes={writes}
        act={act}
        asks={asks}
        onReadClosed={read.close}
        onListSaved={closeList}
        onAskClosed={() => answered(false)}
        onSaved={() => answered(true)}
        onAccount={(id) => leave(accountHref(id))}
        onTicket={onTicket}
        onSlip={onSlip}
        onReadSlip={readSlip}
      />
      <MonthAmountDialog
        sheet={change}
        soon={readOpen && reading?.kind === "ticket"}
        today={data.today}
        onFailed={writes.say}
      />
    </div>
  );
}

/**
 * Home before setup is done (home.md § States, Empty, before setup): no Add
 * button while it shows (`data-no-add`, globals.css).
 */
export function HomeBeforeSetup({
  resume,
  href,
}: {
  resume: boolean;
  href: string;
}) {
  const page = useRef<HTMLDivElement>(null);
  const mark = useShownMark(page, "data-no-add");
  return (
    <div ref={page} {...mark} className={cx(MONTH_COLUMN, "pt-10")}>
      <h1 className="sr-only">Accueil</h1>
      <EmptyState
        icon="edit_note"
        title={HOME_COPY.emptyTitle}
        action={
          <Button variant="primary" href={href}>
            {resume ? HOME_COPY.resume : HOME_COPY.start}
          </Button>
        }
      />
    </div>
  );
}
