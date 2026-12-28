"use client";
import {
  OUTLOOK_COPY as C,
  capitalize,
  formatDayMonth,
  formatMoney,
  formatMonth,
  type IsoDate,
  inMonth,
  lookout,
  type MonthKey,
  monthWord,
  type Outlook,
  type OutlookRow,
  ofMonth,
  outlook,
  projectAccount,
  projectLimit,
  projectOptions,
  readColumn,
  spokenMoney,
  timelineLabel,
} from "@pocket/shared";
import Link from "next/link";
import {
  type CSSProperties,
  Fragment,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { lineEditHref } from "@/ui/activity/action-links";
import { rawCents } from "@/ui/add/amount";
import { useMonthsBundle, useToday } from "@/ui/close/months-store";
import { DiscoveryMouth } from "@/ui/discover/discovery-mouth";
import { tried } from "@/ui/discover/tried";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { groupVars, iconOf, levelFill, percent } from "@/ui/objects/look";
import { MONTH_COLUMN } from "@/ui/objects/page-column";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { PocketSkeleton } from "@/ui/objects/pocket-skeleton";
import { ObjectSheet, SheetDraft } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { Spoken } from "@/ui/objects/spoken";
import { TICKET_DATE, TICKET_STRIP } from "@/ui/objects/ticket-strip";
import { late, useLate } from "@/ui/plan/late-dialog";
import { EmptyState } from "@/ui/pocket/empty-state";
import { hashOfEntry } from "@/ui/pocket/entry";
import { MoneyInText } from "@/ui/pocket/money-text";
import { BarFill } from "@/ui/system/bar-fill";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Chevron } from "@/ui/system/disclosure";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuHandle } from "@/ui/system/menu";
import { Reveal } from "@/ui/system/reveal";
import { useBarHold } from "@/ui/system/use-bar-hold";
import { useSheet } from "@/ui/system/use-sheet";
import { useValueFade } from "@/ui/system/use-value-motion";
import { reducedMotion } from "@/ui/system/web-motion";
import { fromAddress, historyEntry, keepInAddress } from "./address";
import { AHEAD_WEB_COPY as W } from "./copy";
import {
  BarDetails,
  barCard,
  barRing,
  ForecastHeader,
  ForecastPocket,
  Reader,
  SaveError,
  useFutureSave,
} from "./forecast";
import { MonthDetails } from "./month-details";

/** Comptes' account form, fetched by the press that asks for it (HZ-20). */
const accountDialog = late(() => import("./new-account"));

/** A month's column in a strip: whole pixels, so the rhythm never flickers. */
const monthColumn = (count: number) => `round(down, 100% / ${count}, 1px)`;
/** The frame around the month shown, on the same whole-pixel columns. */
const monthFrame = (index: number, count: number): CSSProperties => ({
  insetInlineStart: `calc(${index} * ${monthColumn(count)})`,
  width: monthColumn(count),
});
/** A section's title (the locks' `.shd h4`), in its text role as is. */
const HEADING = "text-object-section-title text-on-surface";
/** The locks' page (`.wide .page`): the month screens' column, 40px under it, 48 from expanded. */
const PAGE = cx(MONTH_COLUMN, "pb-10 expanded:pb-12");
/** The two columns from expanded (the lock's `.wide .cols`): the pocket and its months, the rest. */
const COLUMNS =
  "grid items-start gap-y-7 expanded:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] expanded:gap-x-11";
/** The forecast pocket's label, figure, note and chart, still. */
const POCKET_BLOCKS = [
  "h-5 w-40",
  "mt-1.5 h-14 w-52",
  "mt-2 h-6 w-44",
  "mt-3 h-28 w-full",
];

export function ComingContent() {
  const today = useToday();
  useEffect(() => tried("upcoming"), []);
  const view = useMonthsBundle((s) => outlook(s, today), [today]);
  const sheet = useSheet<"project" | "spread">();
  /** The month a project just saved is in: it opens (HZ-21). */
  const [landed, land] = useState<{ month: MonthKey } | null>(null);
  return (
    <div className={PAGE}>
      <ForecastHeader
        title={C.title}
        action={C.project}
        onClick={
          view?.kind === "plan" ? () => sheet.show("project") : undefined
        }
      />
      {!view ? (
        <>
          <div aria-hidden data-skeleton="" className={COLUMNS}>
            <PocketSkeleton blocks={POCKET_BLOCKS} />
          </div>
          <p className="sr-only" role="status">
            {W.loading}
          </p>
        </>
      ) : view.kind === "empty" ? (
        <EmptyState
          variant="lock"
          title={C.empty}
          action={
            <Button variant="tonal" href="/plan">
              {C.openPlan}
            </Button>
          }
        />
      ) : (
        <>
          <Year
            view={view}
            today={today}
            project={() => sheet.show("project")}
            spread={() => sheet.show("spread")}
            landed={landed}
          />
          {sheet.shown && (
            <Project
              key={sheet.round}
              open={sheet.open}
              view={view}
              spread={sheet.shown === "spread"}
              close={() => {
                sheet.close();
                // Opened from the discovery slip, which its price put away:
                // the focus goes to what the pocket holds.
                const at = document.activeElement;
                if (at === document.body || at?.closest("dialog:not([open])"))
                  document
                    .querySelector<HTMLElement>(".obj-front [role=slider]")
                    ?.focus({ preventScroll: true });
              }}
              onSaved={(month) => {
                sheet.close();
                land({ month });
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
function Year({
  view,
  today,
  project,
  spread,
  landed,
}: {
  view: Outlook;
  today: IsoDate;
  /** _Essayer_, on the discovery slip: _Prévoir un projet_. */
  project: () => void;
  spread: () => void;
  landed: { month: MonthKey } | null;
}) {
  const [index, select] = useState<number | null>(() =>
    readColumn(view, fromAddress("read")),
  );
  const [open, setOpen] = useState<MonthKey | null>(null);
  const [hash, setHash] = useState("");
  const projection = view.projections.find((p) => p.hash === hash);
  const [lineMonth, read] = useState(view.timeline.current + (index ?? 0));
  const { months, tight, short } = view;
  const max = Math.max(1, ...months.map((m) => m.margin));
  const changes = months.flatMap((m) => m.tickets);
  // On arrival (a link to a month): there at once.
  /** The month open, and the history entry it was opened on. */
  const left = useRef<{ month: MonthKey | null; entry?: string }>({
    month: null,
  });
  const reveal = useCallback((month: MonthKey) => {
    setOpen(month);
    left.current = { month, entry: historyEntry() };
    const row = document.getElementById(`month-${month}`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "center" });
  }, []);
  const { list, still, press } = useBarHold<HTMLElement>(open);
  // Pressed on this page (a ticket, _Voir_): the page glides to its bar, which
  // is in its place once the month open above it has closed at once.
  const [asked, ask] = useState<{ month: MonthKey } | null>(null);
  const seen = useRef(Number.NEGATIVE_INFINITY);
  const show = (month: MonthKey | null) => {
    setOpen(month);
    left.current = { month, entry: historyEntry() };
    keepInAddress("month", month);
  };
  const see = (month: MonthKey) => {
    seen.current = performance.now();
    press(month);
    show(month);
    ask({ month });
    document.getElementById(`month-${month}`)?.focus({ preventScroll: true });
  };
  // After useBarHold's own effect: its scroll is done when this one starts.
  useLayoutEffect(() => {
    if (!asked) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(`month-${asked.month}`)?.scrollIntoView({
        block: "center",
        behavior: reducedMotion() ? "instant" : "smooth",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [asked]);
  // The page glides under a double click: its second half isn't for what came
  // under the pointer.
  const once = (event: MouseEvent) => {
    if (event.detail < 2 || performance.now() - seen.current > 600) return;
    event.preventDefault();
    event.stopPropagation();
  };
  // Once the sheet has given the focus back; not again on coming back here.
  const saved = useRef<typeof landed>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per project
  useEffect(() => {
    if (!landed || saved.current === landed) return;
    saved.current = landed;
    see(landed.month);
  }, [landed]);
  // Plan's month list links `/ahead?month=`: that month opens, once.
  const listed = months.map((m) => m.month).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: on arrival only
  useEffect(() => {
    const month = fromAddress("month");
    if (!month || !listed.split(",").includes(month)) return;
    // Back, with the page kept as it was: it stays where it was too.
    const { current } = left;
    if (current.month === month && current.entry === historyEntry()) return;
    reveal(month as MonthKey);
  }, [reveal]);
  useEffect(() => {
    const follow = () => {
      setHash(hashOfEntry());
      if (location.hash === "#lines")
        document.getElementById("lines")?.scrollIntoView();
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  // Refreshes of the local store must not reopen January or steal focus.
  // Nor does Back, with the page kept as it was.
  const followed = useRef("");
  useEffect(() => {
    if (!projection?.id || fromAddress("month")) return;
    const visit = `${projection.id} ${historyEntry()}`;
    if (followed.current === visit) return;
    followed.current = visit;
    reveal(view.from);
  }, [projection?.id, view.from, reveal]);
  return (
    <div className={COLUMNS} onClickCapture={once}>
      <ForecastPocket
        chart={lookout(view, index)}
        index={index}
        onRead={(i) => {
          select(i);
          keepInAddress("read", (i !== null && view.columns[i]?.month) || null);
          read(view.timeline.current + (i ?? 0));
        }}
        slip={
          short
            ? {
                id: short.month,
                node: (
                  <div className="obj-slip mx-2 flex items-center justify-between gap-2">
                    <div>
                      <strong>
                        {C.tooTight(capitalize(monthWord(short.month)))}
                      </strong>
                      <p>
                        <MoneyInText
                          text={C.missing(formatMoney(-short.margin))}
                        />
                      </p>
                    </div>
                    <Button
                      variant="tonal"
                      size="object"
                      onClick={() =>
                        view.spread ? spread() : see(short.month)
                      }
                    >
                      {view.spread ? C.prepare : C.see}
                    </Button>
                  </div>
                ),
              }
            : null
        }
        discovery={
          <DiscoveryMouth screen="upcoming" today={today} onOpen={project} />
        }
      />
      <div className="contents expanded:col-start-2 expanded:row-start-1 expanded:row-span-2 expanded:flex expanded:min-w-0 expanded:flex-col expanded:gap-7">
        {changes.length > 0 ? (
          <section data-follows-pocket="" className="min-w-0">
            <h2 className={cx(HEADING, "mb-3")}>{C.changes}</h2>
            <div
              className={cx(TICKET_STRIP, "expanded:grid expanded:grid-cols-2")}
            >
              {changes.map((t) => {
                // No date: its month alone, never a day made up.
                const [day, word] = t.date
                  ? formatDayMonth(t.date).split(" ")
                  : [null, inMonth(t.month)];
                return (
                  <button
                    type="button"
                    key={t.line.id + t.month}
                    className="obj-ticket flex shrink-0 snap-start flex-col text-start expanded:w-full"
                    style={groupVars(t.color)}
                    onClick={() => see(t.month)}
                  >
                    {/* Home's stub (ticket.tsx): the month on the day's baseline. */}
                    <span className="obj-stub flex w-full items-center gap-1.75 px-3">
                      <span className="flex min-w-0 items-baseline gap-1.75">
                        {day ? (
                          <strong className={TICKET_DATE}>{day}</strong>
                        ) : null}
                        <span className="text-object-detail/4.5 font-medium">
                          {word}
                        </span>
                      </span>
                      <Icon
                        name={iconOf(t.icon)}
                        className="ms-auto opacity-80 [--icon-size:1.375rem]!"
                      />
                    </span>
                    <span className="flex flex-1 flex-col p-3 text-object-label-loose">
                      <span className="flex-1 break-words">{t.line.name}</span>
                      <strong className="num-pencil text-amount-ticket text-pencil">
                        {formatMoney(t.amount)}
                      </strong>
                      <small>{t.reason}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}
        <Timeline timeline={view.timeline} index={lineMonth} read={read} />
      </div>
      <section
        ref={list}
        data-follows-pocket=""
        className="min-w-0 expanded:col-start-1 expanded:row-start-2"
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-2">
          <h2 className={HEADING}>{C.months}</h2>
          {tight.margin >= 0 ? (
            <span className="text-body-medium text-pencil">
              {C.tightest(monthWord(tight.month))}
            </span>
          ) : null}
        </div>
        {months.map((m) => {
          const active = m.month === open;
          const what = m.tickets.map((t) => t.description).join(", ");
          const shown = m.margin >= 0 && what;
          // Its spoken name: _mars 2027, marge prévue 552 €_, then what
          // changes; the drawn words are for the eye.
          const spoken = [
            formatMonth(m.month, "long"),
            m.margin < 0
              ? C.missingSpoken(spokenMoney(-m.margin))
              : C.plannedMargin(spokenMoney(m.margin)),
            shown ? what : "",
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <div key={m.month} data-bar={m.month} className={barCard(active)}>
              <button
                type="button"
                id={`month-${m.month}`}
                aria-expanded={active}
                onClick={() => {
                  press(m.month);
                  show(active ? null : m.month);
                }}
                className={cx(
                  // At 200 % zoom (under 300px) the amount goes under the
                  // month rather than over it (_Septembre_, _787,35 €_).
                  "obj-bar flex min-h-12 w-full items-center gap-x-2 px-3 py-1 text-start max-narrow:flex-wrap",
                  m.margin >= 0 && "bg-month-level-track",
                  barRing(active && "outline-2 outline-primary"),
                )}
              >
                <Spoken name={spoken}>
                  {m.margin < 0 ? (
                    <span className="obj-hatch" data-whole />
                  ) : (
                    <BarFill
                      className="obj-level bg-month-level"
                      {...levelFill(m.margin / max)}
                    />
                  )}
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 max-narrow:basis-full">
                    <span className="font-semibold">
                      {capitalize(monthWord(m.month))}
                    </span>
                    {shown ? (
                      <span className="min-w-0 break-words text-object-detail">
                        <MoneyInText text={what} />
                      </span>
                    ) : null}
                  </span>
                  <strong className="num-pencil max-narrow:ms-auto">
                    {m.margin < 0
                      ? C.short(formatMoney(-m.margin))
                      : formatMoney(m.margin)}
                  </strong>
                </Spoken>
              </button>
              <BarDetails open={active} still={still === m.month}>
                <MonthDetails
                  month={m}
                  projections={view.projections}
                  projection={projection}
                />
                <Button
                  variant="tonal"
                  size="object"
                  href={`/plan?month=${m.month}`}
                >
                  {C.openPlanOf(ofMonth(m.month))}
                </Button>
              </BarDetails>
            </div>
          );
        })}
      </section>
    </div>
  );
}
function Timeline({
  timeline: t,
  index,
  read,
}: {
  timeline: Outlook["timeline"];
  index: number;
  read: (i: number) => void;
}) {
  const [expanded, toggle] = useState<string[]>([]);
  const month = t.months[index] ?? t.now;
  const label = timelineLabel(month, t.now);
  const list = useRef<MenuHandle>(null);
  function name(r: OutlookRow) {
    const content = (
      <>
        {/* Below 350px the lock drops the row's icon for the name. */}
        <Icon
          name={iconOf(r.icon)}
          size={18}
          className="shrink-0 max-slim:hidden"
        />
        {/* Wraps by words, whole, never cut with "…" (FZ-03). */}
        <span data-name="" className="min-w-0 break-words">
          {r.name}
        </span>
      </>
    );
    // Under 300px the name has the row above its strip and amount.
    return r.children ? (
      <button
        type="button"
        className="flex min-h-12 min-w-0 items-center gap-1 pe-1.5 text-start max-narrow:col-span-full"
        aria-expanded={expanded.includes(r.id)}
        onClick={() =>
          toggle(
            expanded.includes(r.id)
              ? expanded.filter((x) => x !== r.id)
              : [...expanded, r.id],
          )
        }
      >
        {content}
        <Chevron
          open={expanded.includes(r.id)}
          className="shrink-0 [--icon-size:1rem]!"
        />
      </button>
    ) : r.lineId ? (
      <Link
        href={lineEditHref(r.lineId, month)}
        prefetch={false}
        className="flex min-h-12 min-w-0 items-center gap-1 pe-1.5 max-narrow:col-span-full"
      >
        {content}
      </Link>
    ) : (
      <span className="flex min-w-0 items-center gap-1 pe-1.5 max-narrow:col-span-full max-narrow:min-h-8">
        {content}
      </span>
    );
  }
  // One grid for every row (the lock's `.yb`/`.yl`): the name in the lock's
  // 118px, 150px once the section itself is 390 wide; the amount as wide as
  // its longest, never wrapping; the strip takes the rest. Below 350px the
  // lock's 96px name and 84px amount, wider only for an amount with cents
  // that doesn't fit (_sur 1 188,48 €_). The scrubber covers the strips'
  // column; the axis sits under it. At 200 % zoom (under 300px, D14.5) each
  // name takes the row above its strip and amount, nothing scrolls sideways,
  // and the scrubber is its own track above the rows (an overlay would cover
  // the names' buttons), its months under it; each strip outlines the month.
  // A section's lines are one more track under it, empty until it opens, so
  // their height opens and closes with the scrubber over them.
  const rowVars = (row: number, stacked: number) =>
    ({ "--row": row, "--stacked": stacked }) as CSSProperties;
  let tracks = 0;
  let stackedTracks = 0;
  const line = (r: OutlookRow, at: CSSProperties | null, first = false) => {
    const c = r.cells[index];
    const peak = Math.max(
      1,
      ...r.cells.flatMap((p) => [Math.abs(p.actual ?? 0), p.planned ?? 0]),
    );
    const actual = index <= t.current && c?.actual != null ? c.actual : null;
    const planned =
      index >= t.current && c?.planned != null && c.actual !== c.planned
        ? c.planned
        : null;
    return (
      <div
        key={r.id}
        data-line=""
        className={cx(
          "col-span-full grid min-h-12 grid-cols-subgrid items-center border-rule max-narrow:pb-1.5",
          !first && "border-t",
          // Placed, so the scrubber's rows are the lines' rows.
          at &&
            "[grid-row:var(--row)] max-narrow:[grid-row:var(--stacked)/span_2] max-narrow:grid-rows-subgrid",
        )}
        style={{ ...groupVars(r.color), ...at }}
      >
        {name(r)}
        <div className="relative flex h-8 items-end" aria-hidden>
          {r.cells.map((p, i) => (
            <span
              key={p.month}
              // Whole-pixel columns (the rhythm never flickers).
              className="relative mx-px h-full min-w-0 shrink-0 grow-0 basis-auto"
              style={{
                inlineSize: `calc(${monthColumn(r.cells.length)} - 2px)`,
              }}
            >
              {i >= t.current ? (
                <span
                  className="absolute inset-x-0 bottom-0 bg-(--fill) opacity-40"
                  style={{ height: percent((p.planned ?? 0) / peak) }}
                />
              ) : null}
              {i <= t.current ? (
                <span
                  className="absolute inset-x-0 bottom-0 bg-(--fill)"
                  style={{
                    height: percent(Math.abs(p.actual ?? 0) / peak),
                  }}
                />
              ) : null}
            </span>
          ))}
          {/* Under 300px: the month shown, outlined on each strip. */}
          <span
            data-strip-month=""
            className="absolute inset-y-0 hidden rounded-extra-small border border-primary m-bar max-narrow:block"
            style={monthFrame(index, t.months.length)}
          />
        </div>
        <span
          data-amount=""
          className="ps-2 text-end max-slim:ps-0 max-narrow:ps-2"
        >
          {actual != null ? (
            <b className="block text-object-label font-semibold whitespace-nowrap">
              <MoneyInText text={formatMoney(actual)} />
            </b>
          ) : null}
          {planned != null ? (
            actual != null ? (
              // Its slant leans past its box: 2px keep it on the end.
              <span className="block pe-0.5 text-object-caption text-pencil italic whitespace-nowrap">
                <MoneyInText text={C.planned(formatMoney(planned))} />
              </span>
            ) : (
              <b className="num-pencil block text-object-label font-semibold text-pencil">
                {formatMoney(planned)}
              </b>
            )
          ) : null}
          {actual == null && planned == null ? (
            <span className="text-object-label text-pencil-line">·</span>
          ) : null}
        </span>
      </div>
    );
  };
  const rows: ReactNode[] = t.rows.map((r, i) => {
    const head = line(r, rowVars(tracks + 1, stackedTracks + 3), i === 0);
    tracks += 1;
    stackedTracks += 2;
    if (!r.children) return head;
    const under = rowVars(tracks + 1, stackedTracks + 3);
    tracks += 1;
    stackedTracks += 1;
    return (
      <Fragment key={r.id}>
        {head}
        <div
          style={under}
          className="col-span-full grid grid-cols-subgrid [grid-row:var(--row)] max-narrow:[grid-row:var(--stacked)]"
        >
          <Reveal
            show={expanded.includes(r.id)}
            className="col-span-full grid-cols-subgrid!"
            inside="col-span-full grid grid-cols-subgrid"
          >
            {r.children.map((child) => line(child, null))}
          </Reveal>
        </div>
      </Fragment>
    );
  });
  return (
    <section
      id="lines"
      data-follows-pocket=""
      className="@container order-last min-w-0 scroll-mt-20"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2">
        <h2 className={HEADING}>{C.byLine}</h2>
        {/* The month's words open its list (HZ-17). */}
        {/* Two years of months: in a short window the list scrolls. */}
        <span className="[&_[role=menu]]:max-h-[calc(100dvh-1rem)]">
          <button
            type="button"
            aria-haspopup="menu"
            aria-label={`${C.month}, ${label}`}
            onClick={(e) => list.current?.openAt(e)}
            className="touch-target rounded-small font-bold"
          >
            {label}
          </button>
          <Menu
            contextOnly
            ref={list}
            label={C.month}
            items={t.months.map((m, i) => ({
              label: timelineLabel(m, t.now),
              checked: i === index,
              onSelect: () => read(i),
            }))}
          />
        </span>
      </div>
      <div>
        <div
          className="grid grid-cols-[minmax(0,7.375rem)_minmax(0,1fr)_max-content] grid-rows-[repeat(var(--rows),auto)] text-object-detail @compact-small:grid-cols-[minmax(0,9.375rem)_minmax(0,1fr)_max-content] max-slim:grid-cols-[minmax(0,6rem)_minmax(0,1fr)_minmax(5.25rem,max-content)] max-narrow:grid-cols-[minmax(0,1fr)_max-content] max-narrow:grid-rows-[auto_auto_repeat(var(--stacked-rows),auto)]"
          style={
            {
              "--rows": tracks,
              "--stacked-rows": stackedTracks,
            } as CSSProperties
          }
        >
          {rows}
          <Reader
            label={C.linesMonth}
            count={t.months.length}
            index={index}
            value={label}
            onRead={read}
            clear={index === t.current ? undefined : () => read(t.current)}
            className="col-start-2 row-span-full max-narrow:col-span-full max-narrow:row-start-1 max-narrow:row-end-auto max-narrow:h-8 max-narrow:border-b max-narrow:border-rule"
          >
            <span
              className="absolute inset-y-0 rounded-extra-small border border-primary m-bar"
              style={monthFrame(index, t.months.length)}
            />
          </Reader>
          <div
            aria-hidden
            className="col-start-2 mt-1.5 flex min-w-max justify-between gap-x-2 text-object-caption text-pencil [grid-row:var(--axis)] max-narrow:col-span-full max-narrow:mb-1 max-narrow:[grid-row:2]"
            style={
              {
                "--axis": tracks + 1,
                // As wide as the strips' whole-pixel cells, not the column.
                inlineSize: `calc(round(down, 100% / ${t.months.length}, 1px) * ${t.months.length})`,
              } as CSSProperties
            }
          >
            {/* One row, 6px under the cursor's end (FZ-02): the first month
                pinned to the strip's start, the last to its end, both with
                their year as the lock (FY-08). Where the strips are
                narrower than the two (130px at 390, 145px needed at the
                lock's 13px), the row grows past them into the amounts'
                column, empty on this row, rather than cut a year. */}
            {[t.months[0], t.months.at(-1)].map((m, i) =>
              m ? (
                <span
                  key={m}
                  className={cx("whitespace-nowrap", i > 0 && "ms-auto")}
                >
                  {formatMonth(m, "short")}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
function Project({
  open,
  view,
  spread,
  close,
  onSaved,
}: {
  open: boolean;
  view: Outlook;
  spread: boolean;
  close: () => void;
  /** Saved: closes too, on the month it is in. */
  onSaved: (month: MonthKey) => void;
}) {
  const proposal = spread ? view.spread : null;
  const { raw, entry, onKey } = useSheetAmount("");
  const [name, setName] = useState("");
  const [target, setTarget] = useState<MonthKey | null>(null);
  const [initial] = useState(view.accounts[0]?.id);
  const [selected, setAccount] = useState(initial);
  const account = projectAccount(view.accounts, selected);
  const showPicker =
    view.accounts.length > 1 ||
    (view.accounts.length === 1 && (!account || selected !== initial));
  const { save, busy, message } = useFutureSave();
  const [adding, add] = useState<{ open: boolean } | null>(null);
  const accounts = useLate(accountDialog, {
    ask: adding,
    setAsk: add,
    where: "project",
    again: add,
  });
  const amount = proposal?.ticket.amount ?? rawCents(raw) ?? 0;
  const choices = projectOptions(view.months, amount);
  const option =
    proposal?.option ?? choices.find((o) => o.month === target) ?? choices[0];
  const i = choices.findIndex((o) => o.month === option?.month);
  // A price that has its answer: the project is tried.
  const answered = !spread && option !== undefined;
  useEffect(() => {
    if (answered) tried("project");
  }, [answered]);
  const title = proposal?.ticket.line.name ?? name.trim();
  const each = option ? formatMoney(option.monthly) : "";
  const lead = !option
    ? ""
    : spread && proposal
      ? C.spreadLead(
          each,
          monthWord(view.from),
          monthWord(proposal.ticket.month),
          formatMoney(amount),
        )
      : C.projectLead(each, monthWord(view.from), formatMoney(option.minimum));
  const head = C.perMonth(each);
  // What a digit typed changes: quietly (ahead.project.preview).
  const monthRef = useValueFade<HTMLElement>(option?.month);
  const leadRef = useValueFade<HTMLParagraphElement>(lead);
  const submit = () =>
    account &&
    option &&
    save(
      {
        kind: "project",
        accountId: account,
        name: title,
        amount,
        month: option.month,
        billId: proposal?.ticket.line.id,
      },
      () => onSaved(proposal?.ticket.month ?? option.month),
    );
  const ready = Boolean(account && title && option && (!spread || proposal));
  const sheet = (
    <ObjectSheet
      open={open}
      onClose={close}
      title={spread ? C.prepareTitle(title) : C.projectTitle}
    >
      <SheetDraft
        typed={
          !spread &&
          !busy &&
          (raw !== "" || entry.refused !== null || name.trim() !== "")
        }
      />
      <form
        noValidate
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) submit();
        }}
      >
        {!spread ? <AmountEntry {...entry} /> : null}
        <Reveal
          show
          fade
          swap={option ? "ready" : amount > 0 ? "tooMuch" : "none"}
        >
          {option ? (
            <div aria-live="polite">
              {!spread ? (
                <div className="flex items-center">
                  <span className="me-auto">
                    <small className="block text-object-detail text-pencil">
                      {i === 0 ? C.earliest : C.ready}
                    </small>
                    <b ref={monthRef} className="block text-title-large">
                      {C.inMonth(formatMonth(option.month, "long"))}
                    </b>
                  </span>
                  <IconButton
                    icon="chevron_left"
                    label={C.sooner}
                    disabled={i <= 0}
                    onClick={() => setTarget(choices[i - 1]?.month ?? null)}
                  />
                  <IconButton
                    icon="chevron_right"
                    label={C.later}
                    disabled={i >= choices.length - 1}
                    onClick={() => setTarget(choices[i + 1]?.month ?? null)}
                  />
                </div>
              ) : null}
              <p ref={leadRef} className="mt-2 text-object-name text-pencil">
                {lead.startsWith(head) ? (
                  <>
                    <b className="text-on-surface">
                      <MoneyInText text={head} />
                    </b>
                    <MoneyInText text={lead.slice(head.length)} />
                  </>
                ) : (
                  <MoneyInText text={lead} />
                )}
              </p>
              {spread
                ? option.margins.map((m) => (
                    <p className="flex justify-between py-2" key={m.month}>
                      {C.marginRow(ofMonth(m.month))}
                      <i className="num-pencil">{formatMoney(m.margin)}</i>
                    </p>
                  ))
                : null}
            </div>
          ) : amount > 0 ? (
            <p role="status">
              <MoneyInText
                text={C.tooMuch(formatMoney(projectLimit(view.months)))}
              />
            </p>
          ) : spread ? (
            C.planChanged
          ) : (
            C.howMuch
          )}
        </Reveal>
        {!spread || showPicker ? (
          <PickRows>
            {!spread ? (
              <PickRow label={C.name}>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={C.namePlaceholder}
                  autoComplete="off"
                  maxLength={30}
                />
              </PickRow>
            ) : null}
            {showPicker ? (
              <PickRow label={C.savingsAccount}>
                <select
                  value={account ?? ""}
                  onChange={(e) =>
                    setAccount(
                      view.accounts.find((a) => a.id === e.target.value)?.id ??
                        selected,
                    )
                  }
                >
                  {!account ? (
                    <option value="" disabled>
                      Choisir
                    </option>
                  ) : null}
                  {view.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </PickRow>
            ) : null}
          </PickRows>
        ) : null}
        {view.accounts.length === 0 ? (
          <Button variant="tonal" onClick={() => add({ open: true })}>
            {C.addSavingsAccount}
          </Button>
        ) : null}
        <SaveError
          message={message}
          onRetry={submit}
          className="[--reveal-gap:--spacing(3)]"
        />
        <Button type="submit" loading={busy} disabled={!ready}>
          {spread ? C.spread : C.addToPlan}
        </Button>
        {spread ? (
          <Button variant="text" onClick={close}>
            {C.later}
          </Button>
        ) : (
          <SheetKeypad onKey={onKey} />
        )}
      </form>
    </ObjectSheet>
  );
  return (
    <>
      {sheet}
      {accounts && adding ? (
        <accounts.NewSavingsAccount
          open={adding.open}
          onMade={setAccount}
          onClose={() => add({ open: false })}
        />
      ) : null}
    </>
  );
}
