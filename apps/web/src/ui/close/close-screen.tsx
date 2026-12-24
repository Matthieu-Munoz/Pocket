"use client";

import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type Cents,
  CLOSE_SHARE_START,
  CLOTURE_COPY,
  type CloseShareState,
  closeBundle,
  closeChanges,
  closeChangeTexts,
  closeFirstText,
  closeMenuLabel,
  closePending,
  closeShareChoose,
  closeShareSet,
  closeShareStep,
  closeShareView,
  type DueItem,
  formatMoney,
  HOME_COPY,
  type Id,
  type IsoDate,
  ignoredCloseTransferText,
  isChangedClose,
  type MonthKey,
  newId,
  reopenFirstText,
  UNDATED_COPY,
  type UndatedWaiting,
  undoSkipCommand,
} from "@pocket/shared";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import {
  lazy,
  type RefObject,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { potHref } from "@/ui/accounts/account-href";
import { PocketDrawing } from "@/ui/objects/filled-pocket";
import { useStoreWriter } from "@/ui/plan/local-data";
import { skipMonth, type Undo, undoably } from "@/ui/plan/plan-writes";
import { useSend } from "@/ui/plan/use-send";
import { MoneyInText, wideSeparators } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { clockValue } from "@/ui/system/motion-clock";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import {
  type BillChoice,
  BillsSlip,
  DueSlip,
  type Paid,
  PaidSheet,
  ShareSheet,
  UndoneSlip,
} from "./bills-slip";
import {
  CLOSE_SYNC_TEXT,
  CLOSE_TEXT,
  closeAction,
  closeTitle,
  monthWord,
} from "./close-copy";
import { CloseLoading } from "./close-loading";
import {
  type CloseExtras,
  closeDetailView,
  closedLate,
  closedWhere,
  closeExtrasOf,
  closeHeader,
  closePocketView,
  closeSlips,
  expectedLeftover,
  potTileView,
  reportsHref,
  shareInputOf,
} from "./close-lock";
import {
  CloseChanges,
  CloseDetail,
  ClosePocketFront,
  LOCK_TITLE,
  LockHeader,
  LockPage,
} from "./close-parts";
import {
  allOrNothing,
  type CloseData,
  closeDataOf,
  closeHref,
  HalfUndone,
  previousEntryUrl,
  reopenedHref,
  returnAfterClose,
  rollbackText,
  titleFocusRequested,
} from "./close-view";
import { LeftoverChoice } from "./leftover-choice";
import { type CatchUpDeps, catchUp } from "./local-run";
import { useCaughtUp, useMonthsBundle, useRun, useToday } from "./months-store";
import type { SlipCarry } from "./slip-glide";
import { SlipPocket, still, useSlipDrop } from "./slip-pocket";
import { useCloseHold } from "./use-close-hold";

type OpenData = Extract<CloseData, { kind: "open" }>;
type ClosedData = Extract<CloseData, { kind: "closed" }>;

const C = CLOTURE_COPY;
const NewPot = lazy(() => import("./new-pot"));
const SLIP_TITLE = "close-slip";

/** Undo may arrive before the close has been sent. Stop polling if the route leaves. */
export async function undoMonthClose(
  signal: AbortSignal,
  sync: CatchUpDeps,
  reopen: () => Promise<unknown>,
  show: (message: string) => void,
): Promise<void> {
  try {
    if (signal.aborted) return;
    if (globalThis.navigator?.onLine === false && sync.read()?.state !== "off")
      return show(CLOSE_SYNC_TEXT.onlineOnly);
    const ready = await catchUp({
      ...sync,
      read: () => {
        signal.throwIfAborted();
        return sync.read();
      },
    });
    if (signal.aborted) return;
    if (!ready) return show(CLOSE_SYNC_TEXT.onlineOnly);
    await reopen();
  } catch (failure) {
    if (!signal.aborted) show(apiErrorMessage(failure));
  }
}

/** The reading page for a month that can't be closed yet (month-close.md § States). */
export function ClosePage({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full flex-col gap-8 px-4 pt-6 pb-24 medium:max-w-180 medium:px-6 medium:pt-10 expanded:px-8">
      {children}
    </div>
  );
}

/** Month not over, or an earlier month to close first (month-close.md § States). */
export function CloseBlocked({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: { label: string; href: string };
}) {
  return (
    <ClosePage>
      <h1 className="text-headline-small text-on-surface medium:text-headline-large">
        {title}
      </h1>
      <p className="text-body-large text-on-surface-variant">{text}</p>
      {action ? (
        <Button variant="primary" href={action.href} className="self-start">
          {action.label}
        </Button>
      ) : null}
    </ClosePage>
  );
}

export function closeFirstProps(month: OpenData["month"], first: string) {
  const f = first as OpenData["month"];
  return {
    title: closeTitle(month),
    text: closeFirstText(f),
    action: { label: closeAction(f), href: closeHref(f) },
  };
}

/** Back where the close was opened from (Home in most cases): × and ←. */
function useLeave() {
  const router = useRouter();
  return () =>
    router.replace(
      returnAfterClose(previousEntryUrl(), window.location.origin),
    );
}

/**
 * Under _Clôturer_ with Cloud Sync on (09-content § Month close): _Envoi de
 * tes modifications avant la clôture…_ while the device catches up, and
 * _Disponible en ligne_ while it is offline.
 */
function CloseSyncNote({
  catching,
  offline,
}: {
  catching: boolean;
  offline: boolean;
}) {
  return (
    <p
      role="status"
      className="mt-1 min-h-4 text-center text-body-small text-on-surface-variant"
    >
      {catching
        ? CLOSE_SYNC_TEXT.catchingUp
        : offline
          ? CLOSE_SYNC_TEXT.onlineOnly
          : ""}
    </p>
  );
}

// ---- an open month: the slips ----

/**
 * Closing a month as locked (month-close.md § As locked): the slips, the
 * front one tall (a bill to confirm, several, then where the leftover
 * goes), the pocket with _Il devrait rester_ or _Reste de novembre_ and
 * Plan's bar, then _Novembre en détail_. Every answer drops its slip into
 * the pocket and can be undone. Closing stays on the page: the pocket closes
 * with the yellow stroke (the closed month replaces this one).
 */
export function CloseScreen({
  data,
  extras,
  onClosed,
  onClosing,
  carry,
}: {
  data: OpenData;
  extras: CloseExtras;
  onClosed?: (id: Id, transfer: number | null) => void;
  /**
   * The close's write and the slip's fall are under way (`true`), then over
   * (`false`): the route keeps this page until the slip is in (D15).
   */
  onClosing?: (on: boolean) => void;
  /** Where its pocket was, for the closed month's to move from. */
  carry?: RefObject<SlipCarry>;
}) {
  const { month, preview } = data;
  const snackbar = useSnackbar();
  const run = useRun();
  const writer = useStoreWriter();
  const send = useSend();
  const gate = useCaughtUp();
  const leave = useLeave();
  const drop = useSlipDrop(carry);
  const [share, setShare] = useState<CloseShareState>(CLOSE_SHARE_START);
  const [error, setError] = useState(false);
  const [closing, setClosing] = useState(false);
  // The month as it was reviewed, once a close was refused because it changed
  // since: the front slip says what, until the next answer. With the names it
  // had then: a line deleted elsewhere has none now.
  const [reviewed, setReviewed] = useState<{
    preview: OpenData["preview"];
    nameOf: (id: string) => string;
  } | null>(null);
  const changesRef = useRef<HTMLDivElement>(null);
  const [choices, setChoices] = useState<Map<string, BillChoice>>(new Map());
  const [paying, setPaying] = useState<DueItem | null>(null);
  const [noting, setNoting] = useState<UndatedWaiting | null>(null);
  const [sharing, setSharing] = useState<{ put: Cents; max: Cents } | null>(
    null,
  );
  // _Créer une poche_: `asked` once its form was wanted, `made` until the
  // pot made is there to be chosen.
  const [potForm, setPotForm] = useState({ asked: false, open: false });
  const [made, setMade] = useState<Id | null>(null);
  const firstPot = useRef<HTMLInputElement>(null);
  const word = monthWord(month);
  const next = monthWord(addMonths(month, 1));
  const nameOf = (id: string) =>
    data.lines.find((l) => l.id === id)?.name ?? "";

  // Just reopened from the closed month (`?reopened=1`): focus on the
  // title, then drop the flag so it is read once.
  useEffect(() => {
    if (!titleFocusRequested(new URLSearchParams(window.location.search)))
      return;
    document.getElementById(LOCK_TITLE)?.focus();
    window.history.replaceState(null, "", closeHref(month));
  }, [month]);

  const unresolved = preview.unresolved;
  // The bills and the purchases with no date not made: both at their plan.
  const pending = closePending(preview);
  const expected = expectedLeftover(preview);
  // No day is known for a purchase with no date: the month's last, at most today.
  const lastDay = (
    data.today < preview.range.end ? data.today : preview.range.end
  ) as IsoDate;
  const header = closeHeader(month, preview.range, null);
  // The leftover's slip is named as the pocket reads it: with the bills
  // still to confirm at their planned amounts, less what already went.
  const slips = closeSlips({
    unresolved,
    undone: extras.undone,
    nameOf,
    leftover: (expected - (preview.alreadySent?.amount ?? 0)) as Cents,
  });
  const front = slips[0]?.id ?? "left";
  const pots =
    preview.leftover - (preview.alreadySent?.amount ?? 0) < 0
      ? data.pots.filter((p) => p.available > 0)
      : data.pots;
  const nextDays = budgetMonthRange(addMonths(month, 1), data.rules).days;
  const input = shareInputOf(preview, pots, nextDays);
  const view = closeShareView(input, share);
  const arrived = made !== null && pots.some((p) => p.id === made);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the pot made arrives
  useEffect(() => {
    if (!arrived || !made) return;
    setMade(null);
    setError(false);
    setShare(closeShareChoose(input, made));
    firstPot.current?.focus({ preventScroll: true });
  }, [arrived]);
  const skipped = data.overrides
    .filter((o) => o.month === month && o.amount === 0)
    .map((o) => o.lineId);

  const lineOf = (id: string) => data.lines.find((l) => l.id === id);
  // Only an open, non-loan account pays (data.accounts lists just those):
  // an archived default is passed over, as on Android.
  const payable = (id: string | null | undefined) =>
    data.accounts.some((a) => a.id === id) ? (id as Id) : null;
  const accountOf = (item: { lineId: string }) =>
    payable(lineOf(item.lineId)?.defaultAccountId) ??
    payable(data.defaultAccountId) ??
    ((data.accounts[0]?.id ?? null) as Id | null);

  const failed = (failure: unknown) => snackbar.show(apiErrorMessage(failure));
  const answer = async (write: () => Promise<unknown>, refused = failed) => {
    try {
      const done = await drop.drop(write);
      if (done) setReviewed(null);
      return done;
    } catch (failure) {
      refused(failure);
      return false;
    }
  };

  const validate = async (item: DueItem, paid: Paid) => {
    const accountId = paid.accountId ?? accountOf(item);
    if (!accountId) throw new Error(CLOSE_TEXT.noPots);
    const { transaction } = await run({
      type: "due.validate",
      pendingOnly: true,
      body: {
        lineId: item.lineId,
        month: item.month,
        amount: paid.amount,
        date: paid.date ?? item.dueDate,
        accountId,
      },
    });
    return () => run({ type: "transaction.delete", id: transaction.id });
  };
  const skip = async (item: DueItem) => {
    const receipt = await run({
      type: "due.skip",
      pendingOnly: true,
      body: { lineId: item.lineId, month: item.month },
    });
    return () => run(undoSkipCommand(receipt));
  };
  const undoable = (text: string, undo: () => Promise<unknown>) =>
    snackbar.show(text, {
      label: HOME_COPY.undo,
      onAction: () => void undo().catch(failed),
    });

  const pay = async (item: DueItem, paid: Paid) => {
    let undo: (() => Promise<unknown>) | null = null;
    if (await answer(async () => (undo = await validate(item, paid))))
      if (undo)
        undoable(
          C.paidSnack(nameOf(item.lineId), formatMoney(paid.amount)),
          undo,
        );
  };
  const notPaid = async (item: DueItem) => {
    let undo: (() => Promise<unknown>) | null = null;
    if (await answer(async () => (undo = await skip(item))))
      if (undo) undoable(C.notPaidSnack(nameOf(item.lineId), word), undo);
  };
  // A purchase with no date: noted in the month being closed, moved to the
  // next one, or left out of this one.
  const noted = async (item: UndatedWaiting, paid: Paid) => {
    const id = newId();
    const date = paid.date ?? lastDay;
    const written = await answer(async () => {
      const accountId = paid.accountId ?? accountOf(item);
      if (!accountId) throw new Error(CLOSE_TEXT.noPots);
      await run({
        type: "transaction.upsert",
        id,
        body: {
          type: "expense",
          amount: paid.amount,
          date,
          accountId,
          countsFor: item.month,
          lineId: item.lineId,
          potId: null,
          toAccountId: null,
          toPotId: null,
          description: null,
          name: null,
          emoji: null,
          paidFromPotId: null,
          tags: [],
        },
      });
    });
    if (written)
      undoable(UNDATED_COPY.noted(nameOf(item.lineId), paid.amount), () =>
        run({ type: "transaction.delete", id }),
      );
  };
  const postpone = async ({ lineId, month: from, moveTo }: UndatedWaiting) => {
    if (!moveTo) return;
    let undo: Undo | null = null;
    const written = await answer(async () => {
      undo = await undoably(
        { ...writer, send },
        { type: "line.postpone", id: lineId, month: from },
      );
    });
    if (written && undo) undoable(UNDATED_COPY.moved(moveTo), undo);
  };
  const leaveOut = async ({ lineId, month: from }: UndatedWaiting) => {
    let undo: Undo | null = null;
    const written = await answer(async () => {
      undo = await skipMonth(writer, {
        lineId,
        month: from,
        amount: 0 as Cents,
      });
    });
    if (written && undo) undoable(UNDATED_COPY.skipped, undo);
  };
  // One button for all of them: the unticked ones weren't paid this month.
  // A failure partway undoes the ones written and is said (D14 XV); when
  // undoing fails too, the bills that stay are named (D14 XV2).
  const all = async () => {
    const bills = unresolved.map((item) => {
      const choice = choices.get(item.lineId);
      return {
        item,
        ticked: choice?.ticked ?? true,
        paid: { amount: item.planned as Cents, ...choice },
      };
    });
    const refused = (failure: unknown) => {
      if (failure instanceof HalfUndone)
        snackbar.show(
          rollbackText(
            bills.map((b) => ({ lineId: b.item.lineId, ticked: b.ticked })),
            failure.stayed,
            nameOf,
          ),
        );
      else failed(failure);
    };
    let undo: (() => Promise<unknown>) | null = null;
    try {
      await drop.drop(async () => {
        undo = await allOrNothing(
          bills.map(
            (b) => () => (b.ticked ? validate(b.item, b.paid) : skip(b.item)),
          ),
        );
      });
      setReviewed(null);
    } catch (failure) {
      return refused(failure);
    }
    const back = undo as (() => Promise<unknown>) | null;
    if (back)
      undoable(
        C.validateBills(bills.filter((b) => b.ticked).length, bills.length),
        () => back().catch(refused),
      );
  };

  const close = async () => {
    if (view.needsChoice) {
      setError(true);
      firstPot.current?.focus();
      return;
    }
    setClosing(true);
    try {
      if (!(await gate.ensure())) {
        snackbar.show(CLOSE_SYNC_TEXT.onlineOnly, {
          label: CLOSE_TEXT.retry,
          onAction: () => void close(),
        });
        return;
      }
      const got: { id: Id | null; transfer: number | null } = {
        id: null,
        transfer: null,
      };
      onClosing?.(true);
      const done = await answer(
        async () => {
          const result = await run({
            type: "month.close",
            expected: preview,
            month,
            body: { leftoverChoice: view.choice },
          });
          got.transfer = result.pendingTransfer?.amount ?? null;
          got.id = result.close.id as Id;
        },
        (failure) => {
          if (isChangedClose(failure)) setReviewed({ preview, nameOf });
          failed(failure);
        },
      );
      if (!done || !got.id) return;
      onClosed?.(got.id, got.transfer);
    } finally {
      onClosing?.(false);
      setClosing(false);
    }
  };

  const dueItem = unresolved.find((u) => `due:${u.lineId}` === front);
  const undone = extras.undone.find((u) => `undone:${u.lineId}` === front);
  const frontBody =
    front === "bills" ? (
      <BillsSlip
        titleId={SLIP_TITLE}
        items={unresolved}
        nameOf={nameOf}
        choices={choices}
        onTick={(lineId, ticked) =>
          setChoices((map) => {
            const item = unresolved.find((u) => u.lineId === lineId);
            const was = map.get(lineId);
            return new Map(map).set(lineId, {
              amount: (item?.planned ?? 0) as Cents,
              ...was,
              ticked,
            });
          })
        }
        onAmount={(item) => setPaying(item)}
        onAll={() => void all()}
      />
    ) : dueItem ? (
      <DueSlip
        titleId={SLIP_TITLE}
        name={nameOf(dueItem.lineId)}
        item={dueItem}
        month={word}
        onPaid={() => void pay(dueItem, { amount: dueItem.planned as Cents })}
        onOther={() => setPaying(dueItem)}
        onNotPaid={() => void notPaid(dueItem)}
      />
    ) : undone ? (
      <UndoneSlip
        titleId={SLIP_TITLE}
        name={nameOf(undone.lineId)}
        item={undone}
        onNote={() => setNoting(undone)}
        onMove={() => void postpone(undone)}
        onSkip={() => void leaveOut(undone)}
      />
    ) : (
      <LeftoverChoice
        titleId={SLIP_TITLE}
        view={view}
        scope={`${share.to} ${share.put}`}
        pots={extras.pots}
        month={word}
        nextMonth={next}
        error={error}
        firstRef={firstPot}
        disabled={gate.offline}
        closing={closing}
        note={<CloseSyncNote catching={gate.catching} offline={gate.offline} />}
        onChoose={(to) => {
          setError(false);
          setShare(closeShareChoose(input, to as Id | "nextMonth"));
        }}
        onStep={(direction) =>
          setShare((s) => closeShareStep(input, s, direction))
        }
        onType={(put, max) => setSharing({ put, max })}
        onCreate={
          data.pots.length === 0 && input.leftover > 0
            ? () => setPotForm({ asked: true, open: true })
            : undefined
        }
        onClose={() => void close()}
      />
    );

  const changes = reviewed
    ? closeChangeTexts(
        closeChanges(reviewed.preview, preview),
        (id) => nameOf(id) || reviewed.nameOf(id),
        next,
      )
    : [];
  const changed = changes.length > 0;
  useEffect(() => {
    if (reviewed && changed) changesRef.current?.focus();
  }, [reviewed, changed]);

  const pocket = closePocketView({
    snapshot: preview,
    month,
    expected,
    unresolved: pending,
  });
  const choice = paying ? choices.get(paying.lineId) : undefined;
  return (
    <LockPage
      header={
        <LockHeader
          title={header.title}
          sub={header.sub}
          done={false}
          leaveLabel={C.close}
          onLeave={leave}
        />
      }
      pocket={
        <SlipPocket
          control={drop}
          slips={slips}
          front={
            <>
              <CloseChanges ref={changesRef} texts={changes} />
              {frontBody}
            </>
          }
          frontLabel={SLIP_TITLE}
          shut={false}
        >
          <ClosePocketFront view={pocket} />
        </SlipPocket>
      }
      detail={
        <CloseDetail
          view={closeDetailView({
            snapshot: preview,
            lines: data.lines,
            month,
            unresolved: pending,
            skipped,
            unplanned: extras.unplanned,
            rules: data.rules,
          })}
          late={null}
          open={["spending"]}
        />
      }
    >
      <PaidSheet
        target={
          paying
            ? {
                name: nameOf(paying.lineId),
                month: paying.month,
                planned: paying.planned as Cents,
                amount: (choice?.amount ?? paying.planned) as Cents,
                date: choice?.date ?? paying.dueDate,
                accountId: choice?.accountId ?? accountOf(paying),
              }
            : null
        }
        from={{
          today: data.today,
          rules: data.rules,
          accounts: data.accounts,
        }}
        onClose={() => setPaying(null)}
        onPaid={(paid) => {
          const item = paying;
          setPaying(null);
          if (!item) return;
          if (front === "bills")
            setChoices((map) =>
              new Map(map).set(item.lineId, { ticked: true, ...paid }),
            );
          else void pay(item, paid);
        }}
      />
      <PaidSheet
        target={
          noting
            ? {
                name: nameOf(noting.lineId),
                month: noting.month,
                planned: noting.planned,
                amount: noting.planned,
                date: lastDay,
                accountId: accountOf(noting),
              }
            : null
        }
        from={{
          today: data.today,
          rules: data.rules,
          accounts: data.accounts,
        }}
        onClose={() => setNoting(null)}
        onPaid={(paid) => {
          const item = noting;
          setNoting(null);
          if (item) void noted(item, paid);
        }}
      />
      <ShareSheet
        target={sharing}
        onClose={() => setSharing(null)}
        onShare={(put) => {
          setSharing(null);
          setShare((s) => closeShareSet(input, s, put));
        }}
      />
      {potForm.asked ? (
        <Suspense fallback={null}>
          <NewPot
            open={potForm.open}
            onClose={() => setPotForm({ asked: true, open: false })}
            onMade={setMade}
          />
        </Suspense>
      ) : null}
    </LockPage>
  );
}

// ---- a closed month ----

/**
 * A closed month as locked: the same page, the pocket closed with the
 * yellow stroke (drawn in only right after closing here), where the money
 * went, the pot with its new balance and the transfer to make with _C’est
 * fait_, then the detail with a late purchase under the sum. _Rouvrir
 * novembre_ is in the menu (only the latest closed month).
 */
export function ClosedSummary({
  data,
  extras,
  confirmedId,
  onReopening,
  carry,
}: {
  data: ClosedData;
  extras: CloseExtras;
  confirmedId?: Id;
  /** _Rouvrir_'s write is under way (`true`), then its dialog has left. */
  onReopening?: (on: boolean) => void;
  carry?: RefObject<SlipCarry>;
}) {
  const { month, close } = data;
  const snackbar = useSnackbar();
  const run = useRun();
  const gate = useCaughtUp();
  const leave = useLeave();
  const drop = useSlipDrop(carry);
  const [asking, setAsking] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [moving, setMoving] = useState(false);
  const word = monthWord(month);
  const fresh = confirmedId === close.id;
  const leftover = close.snapshot.leftover;
  const split = data.split ?? { pot: 0, nextMonth: leftover };
  const choicePot =
    close.leftoverChoice?.kind === "pot" ? close.leftoverChoice.potId : null;
  const pot = extras.pots.find((p) => p.id === choicePot) ?? null;
  const transfer = data.transfers.find(
    (t) =>
      (t.kind === "leftoverToPot" || t.kind === "coverFromPot") &&
      t.deletedAt === null &&
      t.createdAt >= close.closedAt,
  );
  const pending = transfer && transfer.doneAt === null ? transfer : null;
  const latest = data.latestClosed === month;
  const header = closeHeader(month, close.snapshot.range, close);
  const ignored = ignoredCloseTransferText(close, data.transfers, data);

  // Closed here: the focus goes to the title (the slip that had it is gone).
  useEffect(() => {
    if (fresh)
      document.getElementById(LOCK_TITLE)?.focus({ preventScroll: true });
  }, [fresh]);

  const reopen = async () => {
    setReopening(true);
    try {
      if (!(await gate.ensure())) {
        setAsking(false);
        snackbar.show(CLOSE_SYNC_TEXT.onlineOnly, {
          label: CLOSE_TEXT.retry,
          onAction: () => void reopen(),
        });
        return;
      }
      window.history.replaceState(null, "", reopenedHref(month));
      // The open month takes this page's place once its dialog has left.
      onReopening?.(true);
      try {
        await run({ type: "month.reopen", month });
      } catch (failure) {
        window.history.replaceState(null, "", closeHref(month));
        throw failure;
      }
      setAsking(false);
      await new Promise((left) =>
        setTimeout(left, clockValue("--duration-exit")),
      );
      drop.back();
    } catch (failure) {
      snackbar.show(apiErrorMessage(failure), {
        label: CLOSE_TEXT.retry,
        onAction: () => void reopen(),
      });
    } finally {
      onReopening?.(false);
      setReopening(false);
    }
  };

  const moved = async () => {
    if (!pending || moving) return;
    setMoving(true);
    try {
      const { transaction } = await run({
        type: "transfer.done",
        id: pending.id,
        body: { date: data.today },
      });
      snackbar.show(
        C.movedSnack(
          formatMoney(pending.amount),
          pending.kind === "leftoverToPot" ? (pot?.name ?? null) : null,
        ),
        {
          label: HOME_COPY.undo,
          onAction: () =>
            void run({ type: "transaction.delete", id: transaction.id }).catch(
              (e) => snackbar.show(apiErrorMessage(e)),
            ),
        },
      );
    } catch (failure) {
      snackbar.show(apiErrorMessage(failure));
    } finally {
      setMoving(false);
    }
  };

  const inReports = reportsHref(
    month,
    budgetMonthOf(data.today, data.calendar.rules),
  );
  const items: MenuItem[] = [
    ...(inReports ? [{ label: C.seeReports, href: inReports }] : []),
    latest
      ? {
          label: C.reopen(word),
          writes: gate.needsOnline,
          onSelect: () => setAsking(true),
        }
      : {
          label: reopenFirstText(data.latestClosed),
          href: closeHref(data.latestClosed),
        },
  ];

  const over = leftover < 0;
  const potNow = pot
    ? {
        ...pot,
        // The transfer still to make: the pot as it will be.
        balance: (pot.balance +
          (pending
            ? (pending.kind === "leftoverToPot" ? 1 : -1) * pending.amount
            : 0)) as Cents,
      }
    : null;
  const tile = potNow ? potTileView(potNow, potNow.balance) : null;
  const pocket = closePocketView({
    snapshot: close.snapshot,
    month,
    expected: leftover,
    unresolved: [],
    under: closedWhere({
      leftover,
      split,
      potName: pot?.name ?? null,
      month,
    }),
  });
  return (
    <LockPage
      header={
        <LockHeader
          title={header.title}
          sub={header.sub}
          done
          leaveLabel={C.back}
          onLeave={leave}
          menu={
            <span className={TOOLTIPS_END}>
              <Menu
                items={items}
                label={closeMenuLabel(month)}
                icon="more_horiz"
              />
            </span>
          }
        />
      }
      pocket={
        <>
          <SlipPocket
            control={drop}
            slips={[]}
            front={null}
            frontLabel={SLIP_TITLE}
            shut={fresh ? "new" : "done"}
            className="mt-5"
          >
            <ClosePocketFront view={pocket} />
          </SlipPocket>
          {ignored ? (
            <p className="text-body-small text-on-surface-variant">{ignored}</p>
          ) : null}
          {tile && split.pot !== 0 ? (
            <section data-follows-pocket="new" className="flex flex-col">
              <PotLink
                href={
                  extras.archived.includes(tile.id as Id)
                    ? null
                    : potHref(tile.id)
                }
              >
                <PocketDrawing pot={tile} size="detail" />
                <div className="@container min-w-0">
                  {/* The lock's 34px, as on a pot's page; a long amount is
                      set smaller, so it stays whole on one line. */}
                  <b
                    className="block text-amount-pot-goal font-semibold num-ink [font-feature-settings:'lnum','pnum']!"
                    style={{
                      fontSize: `min(var(--text-amount-pot-goal), ${Math.floor(170 / tile.amount.length)}cqi)`,
                    }}
                  >
                    {wideSeparators(tile.amount)}
                  </b>
                  <span className="block text-body-large text-on-surface-variant">
                    {potNow?.goal ? (
                      <MoneyInText
                        text={C.potGoal(tile.name, formatMoney(potNow.goal))}
                      />
                    ) : (
                      tile.name
                    )}
                  </span>
                </div>
              </PotLink>
              <Reveal show={pending !== null}>
                {pending ? (
                  <div className="mt-3 flex min-h-12 flex-wrap items-center justify-between gap-2 text-body-large text-on-surface-variant">
                    <span>{C.toMove(formatMoney(pending.amount), over)}</span>
                    <Button
                      variant="tonal"
                      loading={moving}
                      onClick={() => void moved()}
                    >
                      {C.done}
                    </Button>
                  </div>
                ) : null}
              </Reveal>
            </section>
          ) : null}
        </>
      }
      detail={
        <CloseDetail
          view={closeDetailView({
            snapshot: close.snapshot,
            lines: data.lines,
            month,
            unresolved: [],
            skipped: close.effects.skippedLineIds,
            unplanned: extras.unplanned,
            rules: data.calendar.rules,
          })}
          late={closedLate(extras.late, data.lateChange, month)}
          open={["spending"]}
        />
      }
    >
      <Dialog
        open={asking}
        alert
        onClose={() => setAsking(false)}
        title={C.reopenTitle(word)}
        actions={
          <>
            <Button variant="text" autoFocus onClick={() => setAsking(false)}>
              {C.cancel}
            </Button>
            <Button
              variant="text"
              writes={gate.needsOnline}
              loading={reopening}
              onClick={() => void reopen()}
            >
              {C.reopenButton}
            </Button>
          </>
        }
      >
        {C.reopenBody(pending ? formatMoney(pending.amount) : null)}
        {gate.catching ? (
          <span role="status" className="mt-2 block">
            {CLOSE_SYNC_TEXT.catchingUp}
          </span>
        ) : null}
      </Dialog>
    </LockPage>
  );
}

/** The pot the leftover went to, led to its page (HZ-73) while it is there. */
function PotLink({
  href,
  children,
}: {
  href: string | null;
  children: React.ReactNode;
}) {
  const row =
    "grid grid-cols-[minmax(0,9.375rem)_minmax(0,1fr)] items-center gap-4.5 max-narrow:grid-cols-1";
  return href ? (
    <Link href={href} className={cx(row, "state-layer rounded-large")}>
      {children}
    </Link>
  ) : (
    <div className={row}>{children}</div>
  );
}

// ---- the route ----

/**
 * `/close/2026-11` on the browser's store (local-first plan, Task WM1):
 * the month's state from `closeBundle`, the loading state until the store
 * is open. A month before the first goes to the app's not-found page.
 */
export function CloseRoute({ month }: { month: MonthKey }) {
  // Only the matching command result draws the stroke in, never a sync or a revisit.
  const [confirmedId, setConfirmedId] = useState<Id>();
  // The slip unmounts on success. Its last snapshot cannot tell Undo when
  // the push finishes, so keep the live subscription on the month route.
  const latest = useLatestStore();
  const run = useRun();
  const { show } = useSnackbar();
  const route = useRef<{ month: MonthKey; signal: AbortSignal } | null>(null);
  useLayoutEffect(() => {
    const controller = new AbortController();
    route.current = { month, signal: controller.signal };
    return () => controller.abort();
  }, [month]);
  const closed = (id: Id, transfer: number | null) => {
    const current = route.current;
    if (!current || current.month !== month || current.signal.aborted) return;
    setConfirmedId(id);
    show(
      C.closedSnack(monthWord(month), transfer ? formatMoney(transfer) : null),
      {
        label: HOME_COPY.undo,
        onAction: () =>
          void undoMonthClose(
            current.signal,
            { read: () => latest().sync, syncNow: () => latest().syncNow() },
            () => run({ type: "month.reopen", month }),
            show,
          ),
      },
    );
  };
  // Closing here: the store commits in a few ms, the leftover's slip takes
  // longer to fall. The open month stays on the page until it is in (D15);
  // with reduced motion nothing falls and the swap is immediate (D14 XV2).
  // Kept from the event that starts the close, never written during render.
  // Reopening holds the closed month the same way while its dialog leaves.
  // One pocket for the two pages: it moves from where the other left it.
  const carry = useRef<SlipCarry>({ own: false, tops: null });
  const today = useToday();
  const bundle = useMonthsBundle(
    (s) => {
      const b = closeBundle(s, { today, month });
      return {
        bundle: b,
        extras: closeExtrasOf(s, {
          month,
          closedAt: b.kind === "closed" ? b.close.closedAt : null,
        }),
      };
    },
    [today, month],
  );
  const now = bundle && closeDataOf(bundle.bundle);
  const { shown, hold } = useCloseHold<{
    data: OpenData | ClosedData;
    extras: CloseExtras;
  }>(
    now?.kind === "open" || now?.kind === "closed"
      ? { data: now, extras: bundle?.extras as CloseExtras }
      : null,
  );
  if (!bundle || !now) return <CloseLoading />;
  const { data, extras } = shown ?? { data: now, extras: bundle.extras };
  switch (data.kind) {
    case "notFound":
      return notFound();
    case "notOver":
      return (
        <CloseBlocked
          title={closeTitle(data.month)}
          text={data.text}
          action={{ label: C.seeCurrent, href: "/" }}
        />
      );
    case "closeFirst":
      return <CloseBlocked {...closeFirstProps(data.month, data.first)} />;
    case "open":
      return (
        <CloseScreen
          data={data}
          extras={extras}
          onClosed={closed}
          onClosing={(on) => hold(on, still())}
          carry={carry}
        />
      );
    case "closed":
      return (
        <ClosedSummary
          data={data}
          extras={extras}
          confirmedId={confirmedId}
          onReopening={(on) => hold(on, false)}
          carry={carry}
        />
      );
  }
}
