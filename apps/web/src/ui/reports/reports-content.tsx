"use client";
// Rapports on the browser's store, built to the lock
// (docs/design/prototypes/rapports; docs/design/screens/reports.md): the
// pocket and its columns, the four bars, what wasn't planned. A month read
// is the page's one state, kept in `?month=`.
import {
  REPORTS_COPY as C,
  type IsoDate,
  type MonthKey,
  type ReportBar,
  rapportsView,
} from "@pocket/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMonthsBundle, useToday } from "@/ui/close/months-store";
import { tried } from "@/ui/discover/tried";
import { PocketSkeleton } from "@/ui/objects/pocket-skeleton";
import { EmptyLock } from "@/ui/pocket/empty-lock";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { useMedia } from "@/ui/system/use-compact";
import { REPORTS_WEB_COPY } from "./copy";
import { WhereBars } from "./reports-bars";
import { ReportsPocket } from "./reports-pocket";
import { Unplanned } from "./reports-unplanned";
import {
  closeUrl,
  monthWord,
  type ReportsData,
  readingOf,
  reportsData,
} from "./reports-view";

/** Two columns from `large` (the lock's `.wide .cols`): the pocket and what wasn't planned, the bars. */
const WIDE = "(min-width: 75rem)";
const COLUMNS =
  "grid items-start gap-y-7 large:grid-cols-[minmax(0,26.875rem)_minmax(0,1fr)] large:gap-x-16";

export function ReportsContent({ month }: { month?: string }) {
  const today = useToday();
  useEffect(() => tried("reports"), []);
  const read = useMonthsBundle(
    (s) => ({ data: reportsData(s, today) }),
    [today],
  );
  if (!read) return <ReportsSkeleton />;
  return <Report data={read.data} asked={month} today={today} />;
}

type BarsAt = {
  data: ReportsData | null;
  reading: MonthKey | null;
  /** Whether the lengths ease to what is drawn now. */
  move: boolean;
};

/**
 * The bars ease to another month read, or to the person's own write; another
 * device's change is drawn at once (M4). One flag for the page rather than
 * `BarFill`, which the page's first load has no room for.
 */
export const barsAt = (
  was: BarsAt,
  data: BarsAt["data"],
  reading: BarsAt["reading"],
  own: boolean,
): BarsAt =>
  was.data === data && was.reading === reading
    ? was
    : { data, reading, move: own || was.reading !== reading };

function Report({
  data,
  asked,
  today,
}: {
  data: ReportsData | null;
  asked: string | undefined;
  today: IsoDate;
}) {
  const wide = useMedia(WIDE);
  const months = data?.bundle.months ?? [];
  const [reading, setReading] = useState<MonthKey | null>(() =>
    readingOf(months, asked),
  );
  // On a computer _Au fil du mois_ starts open.
  const [open, setOpen] = useState<ReportBar | null>(() =>
    typeof window !== "undefined" && window.matchMedia(WIDE).matches
      ? "everyday"
      : null,
  );
  const bars = useRef<BarsAt>({ data, reading, move: true });
  bars.current = barsAt(bars.current, data, reading, ownChangeNow());
  const still = !bars.current.move && "[&_.m-bar-plan]:transition-none!";
  const [habit, setHabit] = useState<string | null>(null);
  const read = useCallback((month: MonthKey | null) => {
    setReading(month);
    const url = new URL(window.location.href);
    if (month) url.searchParams.set("month", month);
    else url.searchParams.delete("month");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  // Today's calendar month, before any rule says the budget's.
  if (!data)
    return (
      <EmptyLock
        title={C.firstReport(monthWord(today.slice(0, 7) as MonthKey))}
      />
    );
  const view = rapportsView(months, readingOf(months, reading ?? undefined));
  if (view.firstMonth || view.closedCount === 0) {
    const waiting = view.toClose;
    return (
      <EmptyLock
        title={C.firstReport(monthWord(waiting ?? data.current))}
        action={
          waiting ? (
            <Button variant="tonal" href={closeUrl(waiting)}>
              {C.close}
            </Button>
          ) : (
            <Button variant="tonal" href="/">
              {C.seeCurrent}
            </Button>
          )
        }
      />
    );
  }
  const pocket = <ReportsPocket view={view} today={today} onRead={read} />;
  const where = (
    <WhereBars
      data={data}
      view={view}
      open={open}
      onToggle={(bar) => setOpen(open === bar ? null : bar)}
    />
  );
  const unplanned = (
    <Unplanned
      data={data}
      view={view}
      open={habit}
      onToggle={(key) => setHabit(habit === key ? null : key)}
    />
  );
  return wide ? (
    <div className={cx(COLUMNS, still)}>
      <div className="flex min-w-0 flex-col gap-7">
        {pocket}
        {unplanned}
      </div>
      <div className="min-w-0 pt-2">{where}</div>
    </div>
  ) : (
    <div className={cx("flex flex-col gap-7", still)}>
      {pocket}
      {where}
      {unplanned}
    </div>
  );
}

/** The pocket's label, figure, sentence and columns, still. */
const POCKET_BLOCKS = [
  "h-5 w-48",
  "mt-1.5 h-14 w-52",
  "mt-1 h-6 w-56",
  "mt-3.5 h-32 w-full",
];

/** Loading: the pocket and the bars as blocks of their final height. */
export function ReportsSkeleton() {
  return (
    <>
      <div aria-hidden data-skeleton="" className={COLUMNS}>
        <PocketSkeleton blocks={POCKET_BLOCKS} />
        <div className="hidden h-56 rounded-medium bg-surface-container-high large:block" />
      </div>
      <p className="sr-only" role="status">
        {REPORTS_WEB_COPY.loading}
      </p>
    </>
  );
}
