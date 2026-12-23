"use client";
import {
  SUBSCRIPTIONS_COPY as C,
  formatDayMonth,
  formatMoney,
  formatMonth,
  type Id,
  longDay,
  monthOf,
  type RenewalPayment,
  type Renewals,
  renewalChoices,
  renewals,
  type SubscriptionStop,
  toggleSubscriptionTrial,
  trial,
} from "@pocket/shared";
import { lazy, Suspense, useEffect, useState } from "react";
import { useBundle, useToday } from "@/local/react";
import {
  ForecastHeader,
  ForecastPocket,
  Reveal,
  useFutureSave,
} from "@/ui/ahead/forecast";
import { groupVars, iconOf, levelFill } from "@/ui/objects/look";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { SCREEN_COPY } from "./copy";
import { SubscriptionsSkeleton } from "./subscriptions-skeleton";

/** A list's title, as À venir's and Rapports' (FY-06). */
const HEADING = "text-object-section-title text-on-surface";

// The sheets load once the screen is up, not with its first paint (the
// route's first-load budget, e2e/first-load.spec.ts); fetched right after
// mount, so a sheet still opens if the device then goes offline.
const loadForm = () => import("./subscription-form");
const SubscriptionForm = lazy(() =>
  loadForm().then((m) => ({ default: m.SubscriptionForm })),
);
// The tray too: it opens on _Tester sans_, never with the first paint.
const loadTray = () => import("@/ui/objects/tray");
const Tray = lazy(() => loadTray().then((m) => ({ default: m.Tray })));

export function SubscriptionList() {
  const today = useToday();
  const view = useBundle((state) => renewals(state, today), [today]);
  return view ? <SubscriptionsScreen view={view} /> : <SubscriptionsSkeleton />;
}

export function SubscriptionsScreen({ view: v }: { view: Renewals }) {
  const [selected, select] = useState<number | null>(null);
  const [stop, setStop] = useState<SubscriptionStop | null>(null);
  const ids = stop?.items.map((item) => item.id) ?? [];
  const after = stop?.after ?? false;
  const [open, expand] = useState<string | null>(null);
  const [sheet, edit] = useState<"new" | Id | null>(null);
  const { save, busy, error } = useFutureSave();
  const chart = trial(v, ids, after, selected);
  const { tried, soon, later, due } = chart;
  const first = tried[0];
  const one = tried.length === 1;
  const max = Math.max(1, ...[...soon, ...later].map((r) => r.barCost));
  const changed = v.rows.find((r) => r.corrected);
  useEffect(() => {
    void loadForm();
    void loadTray();
  }, []);
  const reset = () => {
    setStop(null);
    select(null);
  };
  useEffect(() => {
    if (!first) return;
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape" && selected === null && !sheet) {
        setStop(null);
      }
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [first, selected, sheet]);
  // The lock's tray (RC10, WP-07): at the foot of the page on a phone, the
  // dock out of its way; from 1200 under the pocket, in the flow.
  const tray =
    first && stop ? (
      <div data-plan-detail="" data-full-screen-form="" className="contents">
        <Suspense fallback={null}>
          <Tray
            // The order on the tray itself: a `contents` box's order is
            // not its children's, which put the tray over the pocket.
            className="max-large:order-4 [&_[data-tray-primary]]:max-w-full"
            staticWide
            choice={
              tried.every((r) => r.next)
                ? {
                    label: C.when,
                    value: after ? "after" : "now",
                    options: [
                      { value: "now", label: C.now },
                      {
                        value: "after",
                        label:
                          one && first.next
                            ? C.afterDate(formatDayMonth(first.next.date))
                            : C.afterNext,
                      },
                    ],
                    onChange: (x) =>
                      setStop({ ...chart.stop, after: x === "after" }),
                  }
                : undefined
            }
            note={C.cancelReminder(tried.length)}
            primary={
              <Button
                className="h-auto! min-h-button py-2 wrap-anywhere whitespace-normal!"
                loading={busy}
                onClick={() =>
                  save(stop, () => {
                    reset();
                    expand(null);
                  })
                }
              >
                {C.stopAll(tried.length, first.line.name)}
              </Button>
            }
            secondary={
              <Button variant="text" onClick={reset}>
                {one ? C.keep : C.keepAll}
              </Button>
            }
          >
            {error}
          </Tray>
        </Suspense>
      </div>
    ) : null;
  function section(title: string, rows: RenewalPayment[], total?: number) {
    return rows.length ? (
      <section className="mb-7">
        <div className="mb-0.5 flex min-h-10 flex-wrap items-center justify-between gap-x-3">
          <h2 className={HEADING}>{title}</h2>
          {total !== undefined ? (
            <span className="num-pencil text-object-section-title text-pencil">
              {formatMoney(total)}
            </span>
          ) : null}
        </div>
        {rows.map((r) => {
          const { line: l } = r;
          const active = open === r.key;
          const testing = !r.readOnly && ids.includes(l.id);
          const yearly = l.frequency === "yearly";
          return (
            <div
              key={r.key}
              className={cx("mb-2 rounded-small", active && "bg-slip")}
            >
              <button
                type="button"
                className={cx(
                  "obj-bar flex min-h-12 w-full flex-wrap items-center gap-x-2 px-3 py-1 text-start",
                  testing && "outline-1 outline-pencil",
                )}
                style={groupVars("lilas")}
                data-track={!testing || undefined}
                aria-expanded={active}
                onClick={() => expand(active ? null : r.key)}
              >
                {!testing ? (
                  <span
                    className="obj-level opacity-80"
                    {...levelFill(r.barCost / max)}
                  />
                ) : null}
                <Icon name={iconOf(r.icon)} size={20} />
                <span className="flex min-w-0 flex-1 basis-22 flex-wrap items-baseline gap-x-2">
                  <span className="text-object-name font-[550] wrap-anywhere">
                    {l.name}
                  </span>
                  <time
                    className="text-body-medium text-pencil"
                    dateTime={r.next?.date}
                  >
                    {r.date}
                  </time>
                </span>
                <span className={cx("ms-auto", testing && "line-through")}>
                  <strong className="num-pencil">
                    {formatMoney(r.next?.amount ?? l.amount)}
                  </strong>
                  <small className="text-body-medium font-normal text-pencil not-italic">
                    {r.frequency}
                  </small>
                  {testing ? (
                    <span className="sr-only">{C.setAside}</span>
                  ) : null}
                </span>
              </button>
              <Reveal open={active}>
                <p>
                  <strong className="text-amount-title">
                    {formatMoney(
                      yearly ? Math.round(l.amount / 12) : r.perYear,
                    )}
                  </strong>{" "}
                  {yearly ? C.perMonthAverageAfter : C.perYear("").trim()}
                </p>
                {r.since ? (
                  <p className="text-object-detail text-pencil">
                    {C.paidSince(
                      formatMoney(r.paid),
                      formatMonth(monthOf(r.since), "long"),
                      false,
                    )}
                  </p>
                ) : null}
                {r.previous ? (
                  <p className="text-object-detail text-pencil">
                    {C.was(formatMoney(r.previous), formatMoney(l.amount))}
                  </p>
                ) : null}
                {yearly && !r.readOnly && !r.final ? (
                  <PickRows className="mt-2.5">
                    <PickRow label={C.warn}>
                      <select
                        value={l.renewalReminder ?? ""}
                        disabled={busy}
                        onChange={(e) =>
                          save({
                            kind: "remind",
                            id: l.id,
                            value:
                              renewalChoices.find(
                                (c) => c.value === e.target.value,
                              )?.value ?? null,
                          })
                        }
                      >
                        {renewalChoices.map((c, i) => (
                          <option key={c.label} value={c.value ?? ""}>
                            {C.warnOptions[i] ?? c.label}
                          </option>
                        ))}
                      </select>
                    </PickRow>
                  </PickRows>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-1">
                  {r.readOnly ? null : r.final ? (
                    <Button
                      variant="tonal"
                      size="object"
                      onClick={() => save({ kind: "resume", id: l.id })}
                    >
                      {C.keep}
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="tonal"
                        size="object"
                        aria-pressed={testing}
                        onClick={() => {
                          setStop(toggleSubscriptionTrial(stop, r));
                          select(null);
                          expand(null);
                        }}
                      >
                        {testing ? C.keep : C.trySkip}
                      </Button>
                      <Button
                        variant="text"
                        size="object"
                        onClick={() => edit(l.id)}
                      >
                        {SCREEN_COPY.otherPrice}
                      </Button>
                    </>
                  )}
                  {!r.readOnly ? (
                    <Button
                      variant="text"
                      size="object"
                      href={`/plan?line=${l.id}&source=subscriptions`}
                    >
                      {C.edit}
                    </Button>
                  ) : null}
                </div>
              </Reveal>
            </div>
          );
        })}
      </section>
    ) : null;
  }
  const stopped = v.stopped.length ? (
    <section className="max-large:order-3">
      <h2 className={HEADING}>{C.stopped}</h2>
      {v.stopped.map((r) => (
        <div
          className="mt-3 flex items-center justify-between gap-2"
          key={r.line.id}
        >
          <div>
            <strong className="wrap-anywhere">{r.line.name}</strong>
            <p className="text-body-medium text-pencil">
              {C.perYear(formatMoney(r.perYear))}
            </p>
          </div>
          <Button
            variant="text"
            onClick={() => save({ kind: "resume", id: r.line.id })}
          >
            {C.resume}
          </Button>
        </div>
      ))}
    </section>
  ) : null;
  const none = !v.rows.length && !v.stopped.length;
  return (
    <div className={MONTH_COLUMN}>
      <ForecastHeader
        title={C.title}
        action={C.newShort}
        onClick={none ? undefined : () => edit("new")}
      />
      {!first && error}
      {/* Plan's list-detail grid (RC25, WP-14). On a phone one column: the
          pocket, the list, what was stopped, then the tray. */}
      <div className={cx(LIST_DETAIL, "flex flex-col gap-y-7")}>
        <div className="contents large:flex large:min-w-0 large:flex-col large:gap-4">
          <div className="max-large:order-1">
            {soon.length || later.length ? (
              <ForecastPocket
                chart={chart}
                index={selected}
                onRead={select}
                animate={!!first}
                slips={
                  changed?.corrected ? (
                    <div className="obj-slip mx-2 flex flex-wrap items-center justify-between">
                      <div>
                        <strong>
                          {changed.corrected.amount > changed.line.amount
                            ? C.rose(changed.line.name)
                            : SCREEN_COPY.fell(changed.line.name)}
                        </strong>
                        <p>
                          {formatMoney(changed.corrected.amount)} le{" "}
                          {longDay(changed.corrected.date)}
                        </p>
                      </div>
                      <Button
                        size="object"
                        variant="tonal"
                        onClick={() =>
                          changed.corrected &&
                          save({
                            kind: "price",
                            id: changed.line.id,
                            from: changed.line.amount,
                            amount: changed.corrected.amount,
                          })
                        }
                      >
                        {C.update}
                      </Button>
                    </div>
                  ) : null
                }
              />
            ) : (
              <EmptyState
                variant="lock"
                title={C.empty}
                action={
                  none ? (
                    <Button onClick={() => edit("new")}>{C.add}</Button>
                  ) : undefined
                }
              />
            )}
          </div>
          {tray}
          {stopped}
        </div>
        <div className="min-w-0 max-large:order-2">
          {section(C.until(longDay(v.end)), soon, due)}
          {section(C.later, later)}
        </div>
      </div>
      {sheet ? (
        <Suspense fallback={null}>
          <SubscriptionForm view={v} target={sheet} close={() => edit(null)} />
        </Suspense>
      ) : null}
    </div>
  );
}
