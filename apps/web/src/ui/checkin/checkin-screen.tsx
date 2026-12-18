"use client";

import {
  type Cents,
  CHECKIN_COPY,
  checkInAssigned,
  checkInBalanceTitle,
  checkInDoneText,
  checkInFirstWeekText,
  checkInLateChangeText,
  checkInMonthEnded,
  checkInPerDayText,
  checkInRangeText,
  checkInShortText,
  checkInStraddleText,
  checkInTotalSpoken,
  checkInWeekTitle,
  correctedMessage,
  correctPreview,
  type Group,
  type Id,
  type Line,
  lineMonthOf,
  type Transaction,
  type UpcomingView,
  upcomingView,
} from "@pocket/shared";
import Link from "next/link";
import { redirect, useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { useClockOffset } from "@/local/react";
import { lineActivityHref } from "@/ui/activity/links";
import { activityHref, EMPTY_QUERY } from "@/ui/activity/query";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import type { ActivityWorld } from "@/ui/activity/rows";
import { LinePickerDialog } from "@/ui/add/line-picker";
import { closeHref, returnAfterClose } from "@/ui/close/close-view";
import { useMonthsBundle, useRun, useToday } from "@/ui/close/months-store";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { planLineHref } from "@/ui/pocket/budget-rows";
import { HomeLineRow, ROW_TARGET } from "@/ui/pocket/home-line-row";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Chip } from "@/ui/system/chip";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { MoneyField } from "@/ui/system/money-field";
import { clockValue } from "@/ui/system/motion-clock";
import { nextIndex } from "@/ui/system/segmented-logic";
import { useSnackbar } from "@/ui/system/snackbar";
import { CheckInLoading } from "./checkin-loading";
import {
  type AssignedPhase,
  assignUpsert,
  type CheckInData,
  checkInDataOf,
  checkInFigureTitle,
  hasPace,
  type UnplannedRowView,
  unplannedRows,
  unplannedRowView,
  weeklyLineView,
} from "./checkin-view";

type Data = Extract<CheckInData, { kind: "review" }>;

/** How long _Rangée dans Courses_ and its _Annuler_ stay before the row collapses. */
const UNDO_MS = 2000;

/** The reading page (weekly-check-in.md § Web layout): 720px, four sections in one scroll. */
export function CheckInPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container/main mx-auto flex w-full flex-col gap-8 px-4 pt-2 pb-24 medium:max-w-180 medium:px-6 medium:pt-10 expanded:px-8">
      {children}
    </div>
  );
}

/**
 * The page the check-in was opened from, by the Navigation API's previous
 * entry (Chromium, Firefox, Safari 26); null where it is missing.
 */
function previousEntryUrl(): string | null {
  const nav = (
    window as {
      navigation?: {
        currentEntry?: { index: number } | null;
        entries?: () => { url: string | null }[];
      };
    }
  ).navigation;
  const index = nav?.currentEntry?.index;
  if (!nav?.entries || index === undefined || index < 1) return null;
  return nav.entries()[index - 1]?.url ?? null;
}

/** A row's chip assignment: shown with _Annuler_ for 2 s, then collapsed. */
type Assigned = { lineId: Id; lineName: string; phase: AssignedPhase };

/**
 * _Le point de la semaine_ on the web (weekly-check-in.md): one reading
 * page, _Cette semaine_, _Hors plan à ranger_ (chips as a toolbar, the
 * inline _Annuler_), _La semaine prochaine_, the default account's balance
 * (_Corriger_, _C’est le bon_), then _Terminer_ (or _Fermer_ once
 * done), which returns to where it was opened. Every write goes to the
 * browser's store, offline too (local-first plan, Task WM1).
 */
export function CheckInScreen({ data }: { data: Data }) {
  const { review, today } = data;
  const router = useRouter();
  const snackbar = useSnackbar();
  const run = useRun();
  const [assigned, setAssigned] = useState<Record<string, Assigned>>({});
  const [picking, setPicking] = useState<Transaction | null>(null);
  // Keyed by count: every assignment adds its own node to the polite
  // region, so _Rangée dans Courses._ twice is said twice.
  const [announcement, setAnnouncement] = useState({ text: "", n: 0 });
  const announce = (text: string) =>
    setAnnouncement((a) => ({ text, n: a.n + 1 }));
  // The row whose controls swap on this render (chips ⇄ _Annuler_): focus
  // goes to what replaces them. After the dialogs' own effects (a child's
  // effects run first), so it wins over the picker's focus return.
  const refocus = useRef<string | null>(null);
  const unplannedHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const id = refocus.current;
    if (id === null) return;
    refocus.current = null;
    rowControl(id)?.focus();
  });
  const [finishing, setFinishing] = useState(false);
  // Two activations may arrive before the loading state is painted.
  const finishStarted = useRef(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // An assignment's PUT still in flight (true once it landed), and the rows
  // whose Annuler came first: undo waits for the PUT, and a cancelled
  // assignment arms no collapse.
  const inFlight = useRef(new Map<string, Promise<boolean>>());
  const undone = useRef(new Set<string>());
  // Every hors plan row seen: one assigned stays until its window ends,
  // even after a refresh no longer lists it.
  const known = useRef(new Map<string, Transaction>());
  for (const tx of review.unplanned) known.current.set(tx.id, tx);
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
    };
  }, []);

  const lineOf = (id: string | null) =>
    id === null ? undefined : data.lines.find((l) => l.id === id);
  const groupOf = (line: Line | undefined) =>
    line ? data.groups.find((g) => g.id === line.groupId) : undefined;
  const world: ActivityWorld = useMemo(
    () => ({
      today,
      rules: data.rules,
      lines: data.lines,
      groups: data.groups,
      accounts: data.accounts,
      pots: data.pots,
      defaultAccountId: data.defaultAccountId,
    }),
    [data, today],
  );
  const chipNames = data.chips.map((c) => c.name);
  const planned = useMemo(
    () => new Map(data.planned as [Id, Cents][]),
    [data.planned],
  );

  // The store's rows, plus those assigned here until they have collapsed.
  const rows = unplannedRows(review.unplanned, assigned, known.current);

  // A row collapsing with the focus: the next row still listed takes it
  // (the one before, at the end), else the section's heading.
  const focusAfter = (id: string) => {
    const order = [
      ...document.querySelectorAll<HTMLElement>("[data-checkin-row]"),
    ]
      .filter((row) => !row.inert || row.dataset.checkinRow === id)
      .map((row) => row.dataset.checkinRow ?? "");
    const at = order.indexOf(id);
    const next = order[at + 1] ?? order[at - 1];
    const target = next ? rowControl(next) : null;
    (target ?? unplannedHeading.current)?.focus();
  };

  const clearTimer = (id: string) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  };

  // The 2 s window, then the row collapses and the page takes it in.
  const armCollapse = (tx: Transaction) => {
    clearTimer(tx.id);
    timers.current.set(
      tx.id,
      setTimeout(() => {
        timers.current.delete(tx.id);
        const row = document.querySelector(`[data-checkin-row="${tx.id}"]`);
        const hadFocus = row?.contains(document.activeElement) ?? false;
        if (hadFocus) focusAfter(tx.id);
        setAssigned((s) => {
          const a = s[tx.id];
          return a ? { ...s, [tx.id]: { ...a, phase: "collapsing" } } : s;
        });
        // Out of the list once closed up (inert meanwhile).
        setTimeout(() => {
          setAssigned((s) => {
            const a = s[tx.id];
            return a ? { ...s, [tx.id]: { ...a, phase: "gone" } } : s;
          });
        }, clockValue("--duration-standard-spatial-default"));
        // The window over, the region empties (the next assignment adds anew).
        setAnnouncement((a) => ({ text: "", n: a.n }));
      }, UNDO_MS),
    );
  };

  const assign = async (tx: Transaction, line: { id: Id; name: string }) => {
    const text = checkInAssigned(line.name);
    undone.current.delete(tx.id);
    clearTimer(tx.id);
    refocus.current = tx.id;
    setAssigned((s) => ({
      ...s,
      [tx.id]: { lineId: line.id, lineName: line.name, phase: "shown" },
    }));
    announce(text.announcement);
    const put = run({
      type: "transaction.upsert",
      id: tx.id,
      body: assignUpsert(tx, line.id),
    }).then(
      () => true,
      (problem: unknown) => {
        refocus.current = tx.id;
        setAssigned(({ [tx.id]: _, ...rest }) => rest);
        announce("");
        snackbar.show(apiErrorMessage(problem));
        return false;
      },
    );
    inFlight.current.set(tx.id, put);
    const landed = await put;
    if (inFlight.current.get(tx.id) === put) inFlight.current.delete(tx.id);
    if (landed && !undone.current.has(tx.id)) armCollapse(tx);
  };

  const undo = async (tx: Transaction) => {
    undone.current.add(tx.id);
    clearTimer(tx.id);
    // Annuler pressed before the assignment landed: its PUT goes first, so
    // the server ends on the cancel. A failed assignment has nothing to undo.
    const pending = inFlight.current.get(tx.id);
    if (pending && !(await pending)) return;
    try {
      await run({
        type: "transaction.upsert",
        id: tx.id,
        body: assignUpsert(tx, null),
      });
      refocus.current = tx.id;
      setAssigned(({ [tx.id]: _, ...rest }) => rest);
      announce("");
    } catch (problem) {
      // The assignment stands: its window runs again.
      undone.current.delete(tx.id);
      snackbar.show(apiErrorMessage(problem));
      armCollapse(tx);
    }
  };

  const leave = () =>
    router.replace(
      returnAfterClose(previousEntryUrl(), window.location.origin),
    );

  const finish = async () => {
    if (finishStarted.current) return;
    if (review.doneAt !== null) {
      leave();
      return;
    }
    finishStarted.current = true;
    setFinishing(true);
    try {
      await run({ type: "checkIn.done", body: { week: review.week.start } });
      leave();
    } catch (problem) {
      snackbar.show(apiErrorMessage(problem));
      finishStarted.current = false;
      setFinishing(false);
    }
  };

  const done = checkInDoneText(review.doneAt);
  const straddle = checkInStraddleText(review.straddle);
  const firstWeek = checkInFirstWeekText(review.firstWeek);
  const monthEnded = data.monthEnded
    ? checkInMonthEnded(data.monthEnded)
    : null;
  const { monthReminder } = review;
  const balanceAccount = review.balanceCheck
    ? data.accounts.find((a) => a.id === review.balanceCheck?.accountId)
    : undefined;

  return (
    <CheckInPage>
      <header className="flex min-w-0 items-start gap-1">
        <span className="-ms-3 pt-1 medium:hidden">
          <IconButton icon="close" label={CHECKIN_COPY.close} onClick={leave} />
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <h1 className="text-headline-small text-on-surface medium:text-headline-large">
            {CHECKIN_COPY.title}
          </h1>
          <p className="text-body-medium text-on-surface-variant">
            {checkInWeekTitle(review.week)}
          </p>
          {done ? (
            <p className="text-body-medium text-on-surface-variant">{done}</p>
          ) : null}
        </span>
      </header>

      {monthEnded && data.monthEnded ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-large bg-surface-container-low py-2 ps-4 pe-2">
          <Icon
            name="event_available"
            className="shrink-0 text-on-surface-variant"
          />
          <p className="min-w-0 flex-1 text-body-large text-on-surface">
            {monthEnded.text}
          </p>
          <Button variant="text" href={closeHref(data.monthEnded)}>
            {monthEnded.action}
          </Button>
        </div>
      ) : null}

      <Section title={CHECKIN_COPY.sections.week}>
        {review.spent === 0 ? (
          <p className="text-body-large text-on-surface-variant">
            {CHECKIN_COPY.nothingSpent}
          </p>
        ) : (
          <p className="flex flex-col gap-1 expanded:flex-row expanded:flex-wrap expanded:items-baseline expanded:gap-x-2">
            <span className="sr-only">
              {checkInTotalSpoken(review.spent, review.week)}
            </span>
            <span aria-hidden className="text-amount-title num-ink text-ink">
              <MoneyText cents={review.spent} size="title" inRow />
            </span>
            <span aria-hidden className="text-body-medium text-on-surface">
              {checkInRangeText(review.week)}
            </span>
          </p>
        )}
        {firstWeek ? (
          <p className="text-body-medium text-on-surface-variant">
            {firstWeek}
          </p>
        ) : null}
        {review.weeklyLines.length > 0 ? (
          <ul className="-mx-4 flex flex-col">
            {review.weeklyLines.map((row) => {
              const line = lineOf(row.lineId);
              if (!line) return null;
              // The month the line is in: its account's own.
              const lineMonth = lineMonthOf(line, data.today, data);
              return (
                <HomeLineRow
                  key={row.lineId}
                  line={line}
                  group={groupOf(line)}
                  view={weeklyLineView(
                    row,
                    line,
                    review.week,
                    monthReminder.month,
                  )}
                  href={lineActivityHref(line.id as Id, lineMonth)}
                  onMove={null}
                />
              );
            })}
          </ul>
        ) : null}
        <div className="flex flex-col gap-0.5">
          {monthReminder.forecast < 0 ? (
            <p className="text-body-medium text-on-surface">
              {checkInShortText(monthReminder.forecast, monthReminder.month)}
            </p>
          ) : (
            <p className="flex items-baseline justify-between gap-4 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0 text-body-medium text-on-surface">
              <span>{checkInFigureTitle(monthReminder.month, data.rules)}</span>
              <MoneyText cents={monthReminder.forecast} />
            </p>
          )}
          {hasPace(monthReminder) ? (
            <p className="text-body-small text-on-surface-variant">
              {checkInPerDayText(monthReminder.perDay, monthReminder.monthEnd)}
            </p>
          ) : null}
        </div>
        {straddle ? (
          <p className="text-body-medium text-on-surface-variant">{straddle}</p>
        ) : null}
        {review.lateChanges.map((change) => (
          <p
            key={`${change.fromMonth}-${change.intoMonth}`}
            className="text-body-medium text-on-surface-variant"
          >
            {checkInLateChangeText(change)}
          </p>
        ))}
      </Section>

      <Section
        title={CHECKIN_COPY.sections.unplanned}
        headingRef={unplannedHeading}
      >
        {rows.length === 0 ? (
          <p className="text-body-large text-on-surface-variant">
            {CHECKIN_COPY.nothingToTidy}
          </p>
        ) : (
          <>
            <p className="-mt-2 text-body-small text-pencil">
              {CHECKIN_COPY.unplannedHint}
            </p>
            <ul className="-mx-4 flex flex-col">
              {rows.map((tx) => (
                <UnplannedRow
                  key={tx.id}
                  tx={tx}
                  view={unplannedRowView(tx, world, chipNames)}
                  chips={data.chips}
                  assigned={assigned[tx.id] ?? null}
                  onAssign={(line) => void assign(tx, line)}
                  onOther={() => setPicking(tx)}
                  onUndo={() => void undo(tx)}
                />
              ))}
            </ul>
          </>
        )}
        <p className="sr-only" aria-live="polite">
          {announcement.text === "" ? null : (
            <span key={announcement.n}>{announcement.text}</span>
          )}
        </p>
      </Section>

      <Section title={CHECKIN_COPY.sections.nextWeek}>
        {review.dueNextWeek.length === 0 ? (
          <p className="text-body-large text-on-surface-variant">
            {CHECKIN_COPY.nothingDue}
          </p>
        ) : (
          <ul className="-mx-4 flex flex-col">
            {review.dueNextWeek.map((item) => {
              const line = lineOf(item.lineId);
              if (!line) return null;
              return (
                <NextWeekRow
                  key={`${item.lineId}-${item.dueDate}`}
                  line={line}
                  group={groupOf(line)}
                  view={upcomingView(item, line, today)}
                  href={planLineHref(line.id as Id, item.month, data.current)}
                />
              );
            })}
          </ul>
        )}
      </Section>

      {review.balanceCheck && balanceAccount ? (
        <BalanceSection
          accountId={review.balanceCheck.accountId as Id}
          accountName={balanceAccount.name}
          balance={review.balanceCheck.balance}
        />
      ) : null}

      <Button
        variant="primary"
        size="medium"
        fullWidth
        className="medium:w-auto medium:self-end"
        loading={finishing}
        onClick={() => void finish()}
      >
        {review.doneAt === null ? CHECKIN_COPY.finish : CHECKIN_COPY.close}
      </Button>

      <LinePickerDialog
        open={picking !== null}
        data={{
          groups: data.groups,
          lines: data.lines,
          today,
          rules: data.rules,
          accounts: data.accounts,
        }}
        mode="expense"
        planned={planned}
        offerUnplanned={false}
        onClose={() => setPicking(null)}
        onPick={(lineId) => {
          const tx = picking;
          setPicking(null);
          const line = lineOf(lineId);
          if (tx && line)
            void assign(tx, { id: line.id as Id, name: line.name });
        }}
      />
    </CheckInPage>
  );
}

/**
 * A row's control that takes the focus: its chip with the tab stop, else
 * its _Annuler_; null once it has collapsed (inert).
 */
function rowControl(id: string): HTMLElement | null {
  const row = document.querySelector<HTMLElement>(`[data-checkin-row="${id}"]`);
  if (!row || row.inert) return null;
  return (
    row.querySelector<HTMLElement>('[role="toolbar"] [tabindex="0"]') ??
    row.querySelector<HTMLElement>("[data-checkin-undo]")
  );
}

function Section({
  title,
  headingRef,
  children,
}: {
  title: string;
  /** Lets the heading take the focus (tabIndex −1), by this ref. */
  headingRef?: React.Ref<HTMLHeadingElement>;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2
        id={id}
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="text-title-medium text-on-surface focus:outline-none"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * A _Hors plan à ranger_ row: the expense (its tap opens its detail), then
 * the chips as a toolbar (arrow keys between chips, `Enter` assigns): the
 * two suggested lines and _Autre…_ (the line picker). Assigned, it reads
 * _Rangée dans Courses_ with _Annuler_ for 2 s, then collapses. At expanded
 * width the chips sit on the expense's line.
 */
function UnplannedRow({
  tx,
  view,
  chips,
  assigned,
  onAssign,
  onOther,
  onUndo,
}: {
  tx: Transaction;
  view: UnplannedRowView;
  chips: { id: Id; name: string }[];
  assigned: Assigned | null;
  onAssign: (line: { id: Id; name: string }) => void;
  onOther: () => void;
  onUndo: () => void;
}) {
  const [active, setActive] = useState(0);
  const count = chips.length + 1;
  const toolbar = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      if (event.key !== "Home" && event.key !== "End") return;
    }
    const next = nextIndex(active, event.key, count);
    if (next === null) return;
    event.preventDefault();
    setActive(next);
    toolbar.current?.querySelectorAll("button")[next]?.focus();
  };
  const gone = assigned?.phase === "collapsing";
  return (
    <li
      data-checkin-row={tx.id}
      className={cx(
        "grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default",
        gone ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
      inert={gone}
    >
      {/* The padding sits inside the collapsing box: on it, the 0fr track
          would stop at 24px and the list jump when the row leaves. */}
      <div className="min-h-0 overflow-hidden">
        <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2 rounded-small px-4 py-3 expanded:flex-nowrap">
          <Link
            href={activityHref(EMPTY_QUERY, { tx: tx.id as Id })}
            aria-label={view.spoken}
            className={ROW_TARGET}
          />
          <span
            aria-hidden
            className="flex min-w-0 flex-1 basis-56 items-center gap-4 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0"
          >
            <RowAvatarView avatar={view.avatar} size="row" />
            <span className="flex min-w-0 flex-1 flex-col max-[18.75rem]:basis-[calc(100%-3.5rem)]">
              <span className="truncate text-body-large text-on-surface max-[24.375rem]:wrap-break-word max-[24.375rem]:whitespace-normal">
                {view.title}
              </span>
              <span className="truncate text-body-medium text-on-surface-variant max-[24.375rem]:wrap-break-word max-[24.375rem]:whitespace-normal">
                {view.meta}
              </span>
            </span>
            <MoneyText
              cents={view.amount}
              inRow
              className="text-amount-body max-[18.75rem]:ms-14"
            />
          </span>
          <div className="relative z-10 flex min-h-touch-target w-full items-center ps-14 max-[18.75rem]:ps-0 expanded:w-auto expanded:ps-0">
            {assigned ? (
              <span className="flex items-center gap-2">
                <span className="text-body-medium text-on-surface">
                  {checkInAssigned(assigned.lineName).text}
                </span>
                <Button variant="text" data-checkin-undo onClick={onUndo}>
                  {CHECKIN_COPY.undo}
                </Button>
              </span>
            ) : (
              <div
                ref={toolbar}
                role="toolbar"
                aria-label={CHECKIN_COPY.tidyIn}
                className="flex flex-wrap gap-2"
                onKeyDown={onKeyDown}
              >
                {chips.map((chip, i) => (
                  <Chip
                    key={chip.id}
                    tabIndex={i === active ? 0 : -1}
                    onFocus={() => setActive(i)}
                    onClick={() => onAssign(chip)}
                  >
                    {chip.name}
                  </Chip>
                ))}
                <Chip
                  tabIndex={active === chips.length ? 0 : -1}
                  aria-haspopup="dialog"
                  onFocus={() => setActive(chips.length)}
                  onClick={onOther}
                >
                  {CHECKIN_COPY.other}
                </Chip>
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

/** A bill or income due next week (Upcoming row, reading only): its tap opens the line editor. */
function NextWeekRow({
  line,
  group,
  view,
  href,
}: {
  line: Line;
  group: Group | undefined;
  view: UpcomingView;
  href: string;
}) {
  const g = group;
  const dashed = view.ring === "dashed";
  return (
    <li className="relative flex items-start gap-4 rounded-small px-4 py-3 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0">
      <Link href={href} aria-label={view.spoken} className={ROW_TARGET} />
      <span className="relative shrink-0 p-0.5" aria-hidden>
        {g ? (
          <GroupAvatar color={g.color} icon={g.icon} />
        ) : (
          <span className="block size-avatar" />
        )}
        {dashed ? (
          <span className="absolute -inset-0.5 rounded-full border-(length:--spacing-field-border) border-dashed border-pencil-line" />
        ) : null}
      </span>
      <span
        aria-hidden
        className="flex min-w-0 flex-1 flex-col pt-1 max-[18.75rem]:basis-[calc(100%-3.75rem)]"
      >
        <span className="truncate text-body-large text-on-surface max-[24.375rem]:wrap-break-word max-[24.375rem]:whitespace-normal">
          {line.name}
        </span>
        <span className="text-body-medium text-on-surface-variant">
          {view.metaStart}
          {view.icon ? (
            <Icon
              name={view.icon}
              size={18}
              className="ms-1 inline-block align-[-0.25em]"
            />
          ) : null}
          {view.metaEnd}
        </span>
      </span>
      <span
        aria-hidden
        className="pt-1 max-[18.75rem]:ms-15 text-amount-body num-pencil text-pencil font-(--pencil-amount-body-font-weight)"
      >
        {view.amount}
      </span>
    </li>
  );
}

/**
 * The balance check (weekly-check-in.md § Web layout, § Interactions):
 * Pocket's balance of the default account, the bank's figure with the live
 * _Ajustement de −12,40 €_ as its description and its own _Corriger_
 * (`Enter` submits), and _C’est le bon_, which records the check.
 * Either collapses the section to _Solde vérifié_.
 */
function BalanceSection({
  accountId,
  accountName,
  balance,
}: {
  accountId: Id;
  accountName: string;
  balance: Cents;
}) {
  const run = useRun();
  const snackbar = useSnackbar();
  const [typed, setTyped] = useState<Cents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<"correct" | "same" | null>(null);
  const [checked, setChecked] = useState(false);
  const preview = correctPreview(balance, typed ?? balance);

  const save = async (kind: "correct" | "same") => {
    if (saving) return;
    if (kind === "correct" && (typed === null || error)) return;
    setSaving(kind);
    try {
      const { transaction } = await run({
        type: "account.correct",
        id: accountId,
        body: { balance: kind === "same" ? balance : (typed ?? balance) },
      });
      setChecked(true);
      if (transaction) {
        snackbar.show(correctedMessage(preview.gap), {
          label: CHECKIN_COPY.undo,
          onAction: async () => {
            try {
              await run({ type: "transaction.delete", id: transaction.id });
            } catch (problem) {
              snackbar.show(apiErrorMessage(problem));
            }
          },
        });
      }
    } catch (problem) {
      snackbar.show(apiErrorMessage(problem));
    } finally {
      setSaving(null);
    }
  };

  return (
    <Section title={checkInBalanceTitle(accountName)}>
      {checked ? (
        <p className="flex items-center gap-2 text-body-large text-on-surface">
          <Icon name="check" className="text-on-surface-variant" />
          {CHECKIN_COPY.balanceChecked}
        </p>
      ) : (
        <>
          <p className="flex items-baseline justify-between gap-4 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0 text-body-large text-on-surface expanded:justify-start">
            {CHECKIN_COPY.balanceInPocket}
            <MoneyText cents={balance} />
          </p>
          <form
            noValidate
            className="flex flex-col gap-2 expanded:flex-row expanded:items-start expanded:gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save("correct");
            }}
          >
            <MoneyField
              label={CHECKIN_COPY.bankBalance}
              // weekly-check-in.md § Web layout: dense on mouse-first web.
              dense
              value={typed}
              allowZero
              allowNegative
              readOnly={saving !== null}
              errorText={error}
              supportingText={typed === null ? undefined : preview.adjustment}
              className="expanded:flex-1"
              onValueChange={(cents, problem) => {
                setTyped(cents);
                setError(cents === null && problem ? problem : null);
              }}
            />
            {typed !== null ? (
              <Button
                type="submit"
                variant="secondary"
                loading={saving === "correct"}
                className="self-start expanded:mt-6 pointer-fine:expanded:mt-0"
              >
                {CHECKIN_COPY.correct}
              </Button>
            ) : null}
          </form>
          <Button
            flush="start"
            variant="text"
            loading={saving === "same"}
            className="self-start"
            onClick={() => void save("same")}
          >
            {CHECKIN_COPY.sameBalance}
          </Button>
        </>
      )}
    </Section>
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
