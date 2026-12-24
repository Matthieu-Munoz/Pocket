"use client";

import {
  type Cents,
  CLOTURE_COPY,
  COMPTES_COPY,
  checkInMonthEnded,
  formatMoney,
  HOME_COPY,
  type Id,
  MAX_CENTS,
  MINUS,
  newLineGroupId,
  OPERATIONS,
  POINT_COPY,
  type PointChip,
  spokenMoney,
  type Transaction,
  ticketsView,
} from "@pocket/shared";
import Link from "next/link";
import { redirect, useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { useClockOffset } from "@/local/react";
import { amountKey } from "@/ui/accounts/account-sheet-model";
import {
  loadOperationMenu,
  useOperationMenu,
} from "@/ui/activity/use-operation-menu";
import { useNewLine } from "@/ui/add/use-new-line";
import { SlipFigure } from "@/ui/close/bills-slip";
import {
  LOCK_TITLE,
  LockHeader,
  LockPage,
  SlipTitle,
} from "@/ui/close/close-parts";
import {
  closeHref,
  previousEntryUrl,
  returnAfterClose,
} from "@/ui/close/close-view";
import { useMonthsBundle, useRun, useToday } from "@/ui/close/months-store";
import { SlipPocket, useCountTo, useSlipDrop } from "@/ui/close/slip-pocket";
import { operationHref } from "@/ui/home/home-view";
import { SheetAmountField } from "@/ui/objects/amount-entry";
import { groupVars, iconOf } from "@/ui/objects/look";
import { ObjectSheet, useSheetDraft } from "@/ui/objects/sheet";
import { SheetKeypad } from "@/ui/objects/sheet-keypad";
import { BarActions, SpendingBar } from "@/ui/objects/spending-bar";
import { Tickets } from "@/ui/objects/ticket";
import { TotalFigure } from "@/ui/objects/total-figure";
import { planLineHref } from "@/ui/pocket/budget-rows";
import { MoneyInText } from "@/ui/pocket/money-text";
import { BarFill } from "@/ui/system/bar-fill";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import {
  isUnfinishedMoney,
  leftUnfinished,
  pasteRefusal,
  readMoneyInput,
  settledMoneyText,
} from "@/ui/system/money-field-logic";
import { SumLine, useSumTotal } from "@/ui/system/money-field-total";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { useBarHold } from "@/ui/system/use-bar-hold";
import { CheckInLoading } from "./checkin-loading";
import { assignUpsert, type CheckInData, checkInDataOf } from "./checkin-view";
import {
  chipViews,
  dayRows,
  dayTitle,
  nextWeekLeft,
  pointHeader,
  pointPocketView,
  pointSlips,
  purchaseView,
  slipId,
  weekBars,
  weekFinish,
} from "./point-lock";
import { useWeekDone } from "./use-week-done";

type Data = Extract<CheckInData, { kind: "review" }>;
type Slip = Data["point"]["slips"][number];

const P = POINT_COPY;
const SLIP_TITLE = "point-slip";
const DAY_READER = "point-days";
/** An operation, opened by its name or by a right click. */
type OperationMenu = (id: Id, event: MouseEvent<HTMLElement>) => void;

/** The loading state's page. */
export function CheckInPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full flex-col gap-8 px-4 pt-2 pb-24 medium:max-w-180 medium:px-6 medium:pt-10 expanded:px-8">
      {children}
    </div>
  );
}

/**
 * _Point de la semaine_ as locked (D14; prototypes/cloture-point): one slip
 * per purchase without a line, then the bank balance, each dropping into
 * the pocket when answered (every answer undone from the snackbar). The
 * pocket holds the week's days, _Reste à dépenser_ and the amount per day,
 * which count to the engine's new value. The last slip finishes the week:
 * no _Terminer_; the pocket closes with the yellow stroke. Every write goes
 * to the browser's store, offline too.
 */
export function CheckInScreen({ data }: { data: Data }) {
  const { review, point } = data;
  const router = useRouter();
  const snackbar = useSnackbar();
  const run = useRun();
  const drop = useSlipDrop();
  // What was answered here and the store doesn't say (the balance, _Plus
  // tard_), and what it says a moment later (a purchase filed).
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  const [read, setRead] = useState<number | null>(null);
  const [fixing, setFixing] = useState<Id | null>(null);
  // An operation opened from here with questions left: one of them may be
  // answered there.
  const [opened, setOpened] = useState(false);
  const onOpen = () => {
    if (slips.length > 0) setOpened(true);
  };

  const answer = (id: string) => setAnswered((s) => new Set(s).add(id));
  // Its slip is back: the pocket moves down for it.
  const unanswer = (id: string) => {
    drop.back();
    setAnswered((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  };
  const failed = (problem: unknown) => snackbar.show(apiErrorMessage(problem));
  // An _Annuler_ in flight: its snackbar has left but its slip isn't back
  // yet, so the last answer isn't settled and the week isn't written done.
  const undoing = useRef(0);
  const undoable = (text: string, undo: () => Promise<unknown>) =>
    snackbar.show(text, {
      label: HOME_COPY.undo,
      onAction: () => {
        undoing.current += 1;
        void undo()
          .catch(failed)
          .finally(() => {
            undoing.current -= 1;
          });
      },
    });

  const slips = pointSlips(point, answered);
  const front = point.slips.find((s) => slipId(s) === slips[0]?.id) ?? null;
  const done = review.doneAt !== null;

  // The last slip answered here: the stroke draws in at once, however late
  // the write lands; the week is written done (never on arrival) once that
  // answer can't be undone any more (`useWeekDone`). Undone before, its slip
  // comes back.
  const [finishedAt, setFinishedAt] = useState<string | null>(null);
  const offset = useClockOffset();
  const shut = weekFinish(slips.length, answered.size + (opened ? 1 : 0));
  const pending = shut === "new" && !done;
  const { lastAnswered } = useWeekDone(
    pending,
    undoing,
    () => run({ type: "checkIn.done", body: { week: review.week.start } }),
    failed,
  );
  useEffect(() => {
    if (pending) setFinishedAt(new Date(Date.now() + offset).toISOString());
  }, [pending, offset]);

  // After an answer, the next slip's question takes the focus; the last
  // one, the title.
  const refocus = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once the slip is in
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    const to =
      document.getElementById(SLIP_TITLE) ??
      document.getElementById(LOCK_TITLE);
    to?.focus();
  }, [drop.round]);

  const dropThen = async (id: string, write: () => Promise<unknown>) => {
    const last = slips.length === 1;
    try {
      refocus.current = true;
      // Answered within the drop: the next slip shows once this one is in.
      await drop.drop(async () => {
        await write();
        answer(id);
        if (last) lastAnswered();
      });
    } catch (problem) {
      refocus.current = false;
      failed(problem);
    }
  };

  const file = (tx: Transaction, chip: { lineId: Id; name: string }) =>
    dropThen(tx.id, async () => {
      await run({
        type: "transaction.upsert",
        id: tx.id,
        body: assignUpsert(tx, chip.lineId),
      });
      undoable(P.filed(purchaseView(tx, data).title, chip.name), async () => {
        await run({
          type: "transaction.upsert",
          id: tx.id,
          body: assignUpsert(tx, null),
        });
        unanswer(tx.id);
      });
    });

  // _Nouvelle ligne_: the purchase goes in the line made for it. Closed, or
  // made of another kind or for another month, its question stays.
  const newLine = useNewLine<Id>(data.lines, (asked, lineId) => {
    const line = data.lines.find((l) => l.id === lineId);
    if (
      line &&
      front?.kind === "purchase" &&
      front.transaction.id === asked &&
      front.chips.some((chip) => chip.lineId === lineId)
    )
      void file(front.transaction, { lineId, name: line.name });
  });
  // A purchase's own menu, on a right click; its page has it behind its ⋮.
  const { open: openMenu, menu } = useOperationMenu();
  const onMenu: OperationMenu = (id, event) => {
    onOpen();
    openMenu(id, event);
  };
  // After the first paint, so it opens offline too.
  useEffect(() => {
    void loadOperationMenu().catch(() => {});
  }, []);
  // Escape comes back to the week from anywhere, not only from the reader.
  useEffect(() => {
    if (read === null) return;
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open], [popover]:popover-open"))
        return;
      event.preventDefault();
      // The day's list goes with its focus: the reader takes it.
      document.getElementById(DAY_READER)?.focus();
      setRead(null);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [read]);

  const keep = (tx: Transaction) =>
    dropThen(tx.id, async () => {
      await run({
        type: "checkIn.keepUnplanned",
        body: { transactionId: tx.id },
      });
      undoable(P.kept(purchaseView(tx, data).title), async () => {
        await run({
          type: "checkIn.unkeepUnplanned",
          body: { transactionId: tx.id },
        });
        unanswer(tx.id);
      });
    });

  const balanceSlip = front?.kind === "balance" ? front : null;
  // A new default account can have the very same balance. A correction
  // belongs to the account that opened it, never to its replacement.
  if (fixing && fixing !== balanceSlip?.accountId) setFixing(null);
  const correct = (id: string, accountId: Id, balance: Cents) =>
    dropThen(id, async () => {
      const { transaction } = await run({
        type: "account.correct",
        id: accountId,
        body: { balance },
      });
      if (!transaction) {
        // Nothing to take back in the store (the balance was right): the
        // slip comes back to be answered again.
        undoable(P.checked, async () => unanswer(id));
        return;
      }
      undoable(
        P.corrected(formatMoney(Math.abs(transaction.amount))),
        async () => {
          await run({ type: "transaction.delete", id: transaction.id });
          unanswer(id);
        },
      );
    });

  const later = (id: string) => {
    refocus.current = true;
    void drop.drop(async () => answer(id));
  };

  const leave = () =>
    router.replace(
      returnAfterClose(previousEntryUrl(), window.location.origin),
    );

  const doneAt = review.doneAt ?? (pending ? finishedAt : null);
  const header = pointHeader(review.week, doneAt);
  const monthEnded = data.monthEnded
    ? checkInMonthEnded(data.monthEnded)
    : null;

  return (
    <LockPage
      header={
        <LockHeader
          title={header.title}
          sub={header.sub}
          done={doneAt !== null}
          onLeave={leave}
          leaveLabel={doneAt !== null ? CLOTURE_COPY.back : CLOTURE_COPY.close}
        />
      }
      pocket={
        <SlipPocket
          control={drop}
          slips={slips}
          frontLabel={SLIP_TITLE}
          shut={shut}
          front={
            front?.kind === "purchase" ? (
              <PurchaseSlip
                slip={front}
                data={data}
                onFile={(chip) => void file(front.transaction, chip)}
                onKeep={() => void keep(front.transaction)}
                onNew={() =>
                  newLine.show({
                    asked: front.transaction.id,
                    start: {
                      name: "",
                      kind: "spending",
                      groupId: newLineGroupId(
                        "spending",
                        data.groups,
                        data.lines,
                      ),
                      startMonth: front.month,
                      dueDay: null,
                    },
                  })
                }
                onOpen={onOpen}
                onMenu={onMenu}
              />
            ) : front?.kind === "balance" ? (
              <BalanceSlip
                balance={front.balance}
                onSame={() =>
                  void correct(slipId(front), front.accountId, front.balance)
                }
                onFix={() => setFixing(front.accountId)}
                onLater={() => later(slipId(front))}
              />
            ) : null
          }
        >
          <WeekPocket
            data={data}
            answered={answered}
            round={drop.round}
            read={read}
            onRead={setRead}
          />
        </SlipPocket>
      }
      detail={
        <>
          {monthEnded && data.monthEnded ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-large bg-surface-container-low py-2 ps-4 pe-2">
              <p className="min-w-0 flex-1 text-body-large text-on-surface">
                {monthEnded.text}
              </p>
              <Button variant="text" href={closeHref(data.monthEnded)}>
                {monthEnded.action}
              </Button>
            </div>
          ) : null}
          {/* A day read takes the week's place, and gives it back, with a
              quiet fade; from day to day the finger is followed at once. */}
          <Reveal
            show
            fade
            swap={read === null ? "week" : "day"}
            className="flex min-w-0 flex-col gap-6"
          >
            <Underneath
              data={data}
              read={read}
              answered={answered}
              onOpen={onOpen}
              onMenu={onMenu}
            />
          </Reveal>
        </>
      }
    >
      <FixSheet
        open={fixing === balanceSlip?.accountId}
        balance={balanceSlip?.balance ?? (0 as Cents)}
        onClose={() => setFixing(null)}
        onFix={(typed) => {
          setFixing(null);
          if (!balanceSlip || balanceSlip.accountId !== fixing) return;
          void correct(slipId(balanceSlip), balanceSlip.accountId, typed);
        }}
      />
      {newLine.dialog}
      {menu}
    </LockPage>
  );
}

/** A purchase: its lines as tiles (_Ranger dans_), then _Laisser hors plan_. */
function PurchaseSlip({
  slip,
  data,
  onFile,
  onKeep,
  onNew,
  onOpen,
  onMenu,
}: {
  slip: Extract<Slip, { kind: "purchase" }>;
  data: Data;
  onFile: (chip: { lineId: Id; name: string }) => void;
  onKeep: () => void;
  onNew: () => void;
  onOpen: () => void;
  onMenu: OperationMenu;
}) {
  const { transaction } = slip;
  const view = purchaseView(slip.transaction, data);
  const chips = chipViews(slip.chips as readonly PointChip[], data);
  return (
    <>
      <SlipTitle id={SLIP_TITLE} end={view.amount}>
        <Link
          href={operationHref(transaction.id, slip.month)}
          className="state-layer rounded-small"
          onClick={onOpen}
          onContextMenu={(event) => onMenu(transaction.id, event)}
        >
          {view.title}
        </Link>
      </SlipTitle>
      <p className="mt-0.5 text-body-large text-on-surface-variant">
        {view.sub}
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: a set of answers, not fields */}
      <div
        role="group"
        aria-label={P.fileIn}
        className="mt-3.5 grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2"
      >
        {chips.map((chip) => (
          <button
            key={chip.lineId}
            type="button"
            style={groupVars(chip.color)}
            className="cl-tile state-layer relative flex min-h-12 items-center gap-2.5 px-3 py-1.5 text-start"
            onClick={() => onFile(chip)}
          >
            <Icon name={iconOf(chip.icon)} className="shrink-0" />
            <span className="flex min-w-0 flex-col">
              <span className="wrap-break-word text-label-large">
                {chip.name}
                <span className="sr-only">, </span>
              </span>
              <small className="text-body-small text-on-surface-variant">
                {chip.left}
              </small>
            </span>
          </button>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          className="cl-tile state-layer relative flex min-h-12 items-center gap-2.5 px-3 py-1.5 text-start [--fill:var(--color-outline-variant)]"
          onClick={onNew}
        >
          <Icon name="add" className="shrink-0" />
          <span className="min-w-0 text-label-large wrap-break-word">
            {P.newLine}
          </span>
        </button>
      </div>
      <div className="mt-2 flex justify-center">
        <Button variant="text" onClick={onKeep}>
          {P.keep}
        </Button>
      </div>
    </>
  );
}

/** _Ta banque affiche ce solde ?_: _Oui_, _Non, corriger_, _Plus tard_. */
function BalanceSlip({
  balance,
  onSame,
  onFix,
  onLater,
}: {
  balance: Cents;
  onSame: () => void;
  onFix: () => void;
  onLater: () => void;
}) {
  return (
    <>
      <SlipTitle id={SLIP_TITLE}>{P.balanceTitle}</SlipTitle>
      <p className="mt-0.5 text-body-large text-on-surface-variant">
        {P.balanceSub}
      </p>
      <span className="sr-only">{spokenMoney(balance)}</span>
      <SlipFigure cents={balance} pencil={false} />
      <div className="mt-4 flex flex-wrap gap-2 [&>*]:min-w-36 [&>*]:flex-1">
        <Button variant="primary" onClick={onSame}>
          {P.yes}
        </Button>
        <Button variant="tonal" aria-haspopup="dialog" onClick={onFix}>
          {P.fix}
        </Button>
      </div>
      <div className="mt-2 flex justify-center">
        <Button variant="text" onClick={onLater}>
          {P.later}
        </Button>
      </div>
    </>
  );
}

/** _Non, corriger_: _Ta banque affiche_, the amount, _Corriger le solde_. */
function FixSheet({
  open,
  balance,
  onClose,
  onFix,
}: {
  open: boolean;
  balance: Cents;
  onClose: () => void;
  onFix: (balance: Cents) => void;
}) {
  return (
    <ObjectSheet open={open} onClose={onClose} title={P.fixTitle}>
      {open ? <FixForm balance={balance} onFix={onFix} /> : null}
    </ObjectSheet>
  );
}

/** What the sheet asks (exported for its browser test). */
export function FixForm({
  balance,
  onFix,
}: {
  balance: Cents;
  onFix: (balance: Cents) => void;
}) {
  // The locked sheet asks for the bank's figure from scratch. A balance
  // can be zero or overdrawn and has the account limit, not the Add limit.
  const [raw, setDraft] = useState("");
  const result = readMoneyInput(raw, { allowZero: true, allowNegative: true });
  const amount = "cents" in result ? result.cents : null;
  const gap = amount === null ? 0 : amount - balance;
  // More keys can still make it a balance: nothing is wrong yet.
  const waiting = isUnfinishedMoney(raw);
  const refusal = waiting
    ? null
    : "error" in result
      ? result.error
      : Math.abs(gap) > MAX_CENTS
        ? "Montant trop élevé"
        : null;
  // What was pasted wasn't a balance: said until the next edit, and the one
  // still there corrects nothing until then (KD3).
  const [pasted, setPasted] = useState<string | null>(null);
  const typed = refusal || pasted ? null : amount;
  const total = useSumTotal(refusal ? "" : raw);
  useSheetDraft(raw !== "");
  return (
    <form
      noValidate
      className="flex flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (typed === null) return;
        onFix(typed);
      }}
    >
      <div className="flex items-center justify-center [container-type:inline-size] [--entry-width:calc(100cqi-5rem)]">
        <Button
          type="button"
          variant="text"
          aria-label={COMPTES_COPY.sign}
          onClick={() => {
            setPasted(null);
            setDraft(amountKey(raw, "sign", false));
          }}
        >
          ±
        </Button>
        <div className="min-w-0">
          <SheetAmountField
            ink
            shown={raw.replace("-", MINUS)}
            ownLine
            refusal={pasted ?? refusal}
            unfinished={leftUnfinished(raw)}
            onSettled={() => setDraft(settledMoneyText)}
            onJoined={() => setPasted("Indique un montant")}
            onInput={(event) => {
              // The balance still there, put back over itself: it counts again.
              if (event.currentTarget.value === raw.replace("-", MINUS))
                setPasted(null);
            }}
            onChange={(event) => {
              const next = event.currentTarget.value;
              const { inputType = "" } = event.nativeEvent as InputEvent;
              const refused = pasteRefusal(next, inputType);
              setPasted(refused);
              if (!refused) setDraft(next);
            }}
          />
        </div>
      </div>
      <SumLine
        total={pasted ? null : total}
        note={
          typed === null
            ? P.inPocket(formatMoney(balance))
            : gap === 0
              ? P.same
              : P.diffPocket(formatMoney(Math.abs(gap)), gap < 0)
        }
      />
      <Button
        type="submit"
        variant="primary"
        fullWidth
        className="mt-4"
        disabled={typed === null}
      >
        {P.fixButton}
      </Button>
      <SheetKeypad
        onKey={(key) => {
          setPasted(null);
          if (key === "clear") setDraft("");
          else if (!refusal || key === "back")
            setDraft(amountKey(raw, key, false));
        }}
      />
    </form>
  );
}

/**
 * The pocket: _Dépensé cette semaine_ (or the day read), one column per
 * day with its yellow part still to file, then _Reste à dépenser_ and the
 * amount per day, counting to the engine's new value.
 */
/** Four fifths of the days' 7rem at most, never a speck. */
const tall = (part: number) => `max(${part * 5.6}rem, 4px)`;

function WeekPocket({
  data,
  answered,
  round,
  read,
  onRead,
}: {
  data: Data;
  answered: ReadonlySet<string>;
  /** Counts the answers that landed (SlipDrop). */
  round: number;
  read: number | null;
  onRead: (day: number | null) => void;
}) {
  const view = pointPocketView(data.point, answered, read);
  // A slip that landed (its write settled before it had fallen), or its undo.
  const scope = `${round} ${answered.size}`;
  const forecast = useCountTo(data.point.forecast, scope);
  const perDay = useCountTo(data.point.perDay, scope);
  const reader = useDayReader(read, onRead);
  return (
    <div className="px-pocket-inset pt-3.25">
      <div className="flex min-h-12 items-center justify-between gap-2">
        <p className="text-object-name">{view.label}</p>
        <Reveal show={read !== null} fade as="span" className="-me-2">
          <IconButton
            icon="close"
            label={P.backToWeek}
            onClick={() => onRead(null)}
          />
        </Reveal>
      </div>
      <div aria-hidden>
        <TotalFigure amount={view.amount} tone="ink" />
      </div>
      <div
        id={DAY_READER}
        role="slider"
        tabIndex={0}
        aria-label={P.dayReader}
        aria-valuemin={0}
        aria-valuemax={7}
        aria-valuenow={read ?? 7}
        aria-valuetext={view.valueText}
        data-reading={read !== null || undefined}
        className="cl-days focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-brand"
        {...reader}
      >
        {view.columns.map((c, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the week's seven days
            key={i}
            className="cl-day"
            data-on={i === read || undefined}
          >
            <span className="cl-bars">
              <BarFill
                big
                scope={scope}
                className="cl-bar"
                data-to-sort=""
                data-zero={c.toSort <= 0 || undefined}
                style={{ blockSize: c.toSort > 0 ? tall(c.sortHeight) : 0 }}
              />
              <BarFill
                big
                scope={scope}
                className="cl-bar"
                data-none={(c.height <= 0 && c.toSort <= 0) || undefined}
                data-zero={(c.height <= 0 && c.toSort > 0) || undefined}
                style={{
                  blockSize:
                    c.height > 0 ? tall(c.height) : c.toSort > 0 ? 0 : 2,
                }}
              />
            </span>
            <small className="pt-1 text-center text-body-small">
              <span className="max-narrow:hidden">{c.label}</span>
              <span className="narrow:hidden">{c.label[0]}</span>
            </small>
          </span>
        ))}
      </div>
      <p className="mt-2 flex min-h-5 items-center gap-1.5 text-object-detail">
        {view.key ? (
          <>
            <i aria-hidden className="cl-key" />
            {view.key}
          </>
        ) : null}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 max-narrow:flex-col">
        <p className="flex min-w-0 grow flex-col">
          <b className="text-title-large font-semibold num-ink max-narrow:text-title-medium">
            {formatMoney(forecast, { centsMode: "always" })}
          </b>
          <small className="text-body-medium obj-note">{P.remaining}</small>
        </p>
        <p className="flex min-w-0 grow-[1.2] flex-col">
          <b className="text-title-large font-semibold num-ink max-narrow:text-title-medium">
            {formatMoney(perDay, { centsMode: "always" })}
          </b>
          <small className="text-body-medium obj-note">{P.perDay}</small>
        </p>
      </div>
    </div>
  );
}

/** Tap, drag, the arrows, Home and End read a day; the same day, the week (Escape is the screen's). */
function useDayReader(
  read: number | null,
  onRead: (day: number | null) => void,
) {
  const drag = useRef<{ x: number; moved: boolean; was: number | null } | null>(
    null,
  );
  const dayAt = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = Math.floor(((event.clientX - box.left) / box.width) * 7);
    const day = Math.max(0, Math.min(6, at));
    return getComputedStyle(event.currentTarget).direction === "rtl"
      ? 6 - day
      : day;
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button) return;
      drag.current = { x: event.clientX, moved: false, was: read };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || (!d.moved && Math.abs(event.clientX - d.x) <= 6)) return;
      d.moved = true;
      const day = dayAt(event);
      if (day !== read) onRead(day);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      drag.current = null;
      if (!d || d.moved) return;
      const day = dayAt(event);
      onRead(day === d.was ? null : day);
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const step = (
        { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as Record<
          string,
          number
        >
      )[event.key];
      if (!step && event.key !== "Home" && event.key !== "End") return;
      event.preventDefault();
      const at = read ?? 7;
      const next = step ? at + step : event.key === "Home" ? 0 : 7;
      onRead(next >= 7 ? null : Math.max(0, next));
    },
  };
}

/**
 * Under the pocket: a day's purchases while one is read; else _Budget de
 * la semaine_, _Tes achats_ on a computer, then _La semaine prochaine_.
 */
function Underneath({
  data,
  read,
  answered,
  onOpen,
  onMenu,
}: {
  data: Data;
  read: number | null;
  answered: ReadonlySet<string>;
  onOpen: () => void;
  onMenu: OperationMenu;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const { list: barList, still, press } = useBarHold<HTMLUListElement>(open);
  const bars = weekBars(data);
  const rows = dayRows(data.point, data, read, answered);
  const left = nextWeekLeft(data);
  const tickets = useMemo(
    () =>
      ticketsView({
        due: data.review.dueNextWeek,
        today: data.today,
        monthEnd: data.review.week.end,
        lines: data.lines,
        groups: data.groups,
        accounts: data.accounts,
        defaultAccountId: data.defaultAccountId,
        pots: data.pots,
      }),
    [data],
  );
  const list = <PurchaseList rows={rows} onOpen={onOpen} onMenu={onMenu} />;
  if (read !== null)
    return (
      <Section title={dayTitle(data.point, read)}>
        {rows.length ? (
          list
        ) : (
          <p className="text-body-medium text-on-surface-variant">
            {P.nothingSpent}
          </p>
        )}
      </Section>
    );
  return (
    <>
      {bars.length ? (
        <Section title={P.weekBudget}>
          <ul ref={barList} className="flex flex-col gap-2">
            {bars.map((bar) => (
              <li key={bar.id} data-bar={bar.id}>
                <SpendingBar
                  bar={bar}
                  open={open === bar.id}
                  still={still === bar.id}
                  note={bar.sentence}
                  onToggle={() => {
                    press(bar.id);
                    setOpen(open === bar.id ? null : bar.id);
                  }}
                >
                  <p className="text-body-medium">{bar.sentence}</p>
                  <BarActions
                    actions={[OPERATIONS]}
                    onAction={() => router.push(bar.operations)}
                  />
                </SpendingBar>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {rows.length ? (
        <div className="max-expanded:hidden">
          <Section title={P.purchases}>{list}</Section>
        </div>
      ) : null}
      <Section
        title={P.nextWeek}
        end={
          tickets.count ? (
            <b className="num-pencil text-pencil">
              {formatMoney(
                data.review.dueNextWeek.reduce((a, d) => a + d.planned, 0),
              )}
            </b>
          ) : null
        }
      >
        {tickets.count ? (
          <>
            <Tickets
              view={tickets}
              datesEach
              onOpen={({ lineId, month }) =>
                router.push(planLineHref(lineId, month, data.current))
              }
            />
            {left ? (
              <p className="text-body-medium text-on-surface-variant">
                <MoneyInText text={left} />
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-body-medium text-on-surface-variant">
            {P.nothingPlanned}
          </p>
        )}
      </Section>
    </>
  );
}

function Section({
  title,
  end,
  children,
}: {
  title: string;
  end?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="text-title-medium text-on-surface">{title}</h2>
        {end}
      </header>
      {children}
    </section>
  );
}

/** Each opens its operation; a right click has its menu. */
function PurchaseList({
  rows,
  onOpen,
  onMenu,
}: {
  rows: ReturnType<typeof dayRows>;
  onOpen: () => void;
  onMenu: OperationMenu;
}) {
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex border-b border-outline-variant last:border-b-0"
        >
          <Link
            href={row.href}
            className="state-layer focus-inset -mx-2 flex min-h-12 flex-1 items-center gap-3 rounded-small px-2"
            onClick={onOpen}
            onContextMenu={(event) => onMenu(row.id, event)}
          >
            <span className="min-w-0 flex-1 text-body-large text-on-surface wrap-break-word">
              {row.name}
              {row.tag ? (
                <small
                  className={cx(
                    "ms-2 text-body-small text-on-surface-variant",
                    row.tag === P.toSortTag && "text-on-surface",
                  )}
                >
                  {row.tag}
                </small>
              ) : null}
            </span>
            {row.day ? (
              <small className="text-body-small text-on-surface-variant">
                {row.day}
              </small>
            ) : null}
            <b className="num-ink text-body-large">{row.amount}</b>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * `/check-in` on the browser's store (local-first plan, Task WM1): the
 * week `?week=` names, else the shared rule at this moment; the loading
 * state until the store is open. Before setup: Home.
 */
export function CheckInRoute({ week }: { week?: string }) {
  const today = useToday();
  // The week at the page's opening, at the store's corrected clock (R4).
  const offset = useClockOffset();
  const now = useMemo(() => new Date(Date.now() + offset), [offset]);
  const data = useMonthsBundle(
    (s) => checkInDataOf(s, { today, now, week }),
    [today, now, week],
  );
  if (!data) return <CheckInLoading />;
  if (data.kind === "setup") redirect("/");
  return <CheckInScreen data={data} />;
}
