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
import { useEffect, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useBundle, useToday } from "@/local/react";
import {
  BarDetails,
  barCard,
  barRing,
  ForecastHeader,
  ForecastPocket,
  SaveError,
  useFutureSave,
} from "@/ui/ahead/forecast";
import { groupVars, iconOf, levelFill } from "@/ui/objects/look";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { EmptyState } from "@/ui/pocket/empty-state";
import { BarFill } from "@/ui/system/bar-fill";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { useSnackbar } from "@/ui/system/snackbar";
import { useBarHold } from "@/ui/system/use-bar-hold";
import { useSheet } from "@/ui/system/use-sheet";
import { SCREEN_COPY } from "./copy";
import { SubscriptionsSkeleton } from "./subscriptions-skeleton";
import { useLoaded } from "./use-loaded";

/** A list's title, as À venir's and Rapports' (FY-06). */
const HEADING = "text-object-section-title text-on-surface";

// The sheets load once the screen is up, not with its first paint (the
// route's first-load budget, e2e/first-load.spec.ts); fetched right after
// mount, so a sheet still opens if the device then goes offline.
const loadForm = () => import("./subscription-form");
// The tray too: it opens on _Tester sans_, never with the first paint.
const loadTray = () => import("@/ui/objects/tray");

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
  const { list, still, press } = useBarHold<HTMLDivElement>(open);
  const sheet = useSheet<"new" | Id>();
  const snackbar = useSnackbar();
  // It didn't come: say so, and leave the button ready for another press.
  const form = useLoaded(loadForm, sheet.round, (error) => {
    if (sheet.close()) snackbar.show(apiErrorMessage(error));
  });
  const Tray = useLoaded(loadTray, stop, (error) => {
    if (!stop) return;
    reset();
    snackbar.show(apiErrorMessage(error));
  })?.Tray;
  const { save, busy, message } = useFutureSave();
  const chart = trial(v, ids, after, selected);
  const { tried, soon, later, due } = chart;
  const first = tried[0];
  const one = tried.length === 1;
  const max = Math.max(1, ...[...soon, ...later].map((r) => r.barCost));
  const changed = v.rows.find((r) => r.corrected);
  const reset = () => {
    setStop(null);
    select(null);
  };
  useEffect(() => {
    if (!first) return;
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape" && selected === null && !sheet.open) {
        setStop(null);
      }
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [first, selected, sheet.open]);
  // The lock's tray (RC10, WP-07): at the foot of the page on a phone, the
  // dock out of its way; from 1200 under the pocket, in the flow. It opens
  // its height and leaves (Reveal): what sticks to the foot, and what bleeds
  // to the page's edges, is what opens, so on a phone it comes up from there.
  const tray = (
    <Reveal
      show={Boolean(first && stop && Tray)}
      className="max-large:-mx-4 max-large:order-4 max-large:mt-4.5 max-large:[--reveal-gap:--spacing(11.5)] large:[--reveal-gap:--spacing(4)] max-large:[@media(min-height:28.0625rem)]:sticky max-large:bottom-0 max-large:z-(--z-sticky)"
    >
      {first && stop && Tray ? (
        <div data-plan-detail="" data-full-screen-form="">
          <Tray
            className="max-large:static max-large:mx-0 max-large:mt-0 [&_[data-tray-primary]]:max-w-full"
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
            <SaveError message={message} />
          </Tray>
        </div>
      ) : null}
    </Reveal>
  );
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
              data-row=""
              data-bar={r.key}
              className={barCard(active)}
            >
              <button
                type="button"
                className={cx(
                  "obj-bar flex min-h-12 w-full flex-wrap items-center gap-x-2 px-3 py-1 text-start",
                  barRing(testing && "outline-1 outline-pencil"),
                )}
                style={groupVars("lilas")}
                data-track={!testing || undefined}
                aria-expanded={active}
                onClick={() => {
                  press(r.key);
                  expand(active ? null : r.key);
                }}
              >
                {/* Set aside, its level empties. */}
                <BarFill
                  scope={ids.join()}
                  className="obj-level opacity-80"
                  {...levelFill(testing ? 0 : r.barCost / max)}
                />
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
              <BarDetails open={active} still={still === r.key}>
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
                        onClick={() => sheet.show(l.id)}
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
              </BarDetails>
            </div>
          );
        })}
      </section>
    ) : null;
  }
  const stopped = v.stopped.length ? (
    <section data-follows-pocket="" className="max-large:order-3">
      <h2 className={HEADING}>{C.stopped}</h2>
      {v.stopped.map((r) => (
        <div
          data-row=""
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
        onClick={none ? undefined : () => sheet.show("new")}
      />
      <SaveError message={first ? "" : message} />
      {/* Plan's list-detail grid (RC25, WP-14). On a phone one column: the
          pocket, the list, what was stopped, then the tray. */}
      <RowFades scope="" rows="[data-row]" own>
        <div className={cx(LIST_DETAIL, "flex flex-col gap-y-7")}>
          <div className="contents large:flex large:min-w-0 large:flex-col large:gap-4">
            <div className="max-large:order-1">
              {soon.length || later.length ? (
                <ForecastPocket
                  chart={chart}
                  index={selected}
                  onRead={select}
                  animate={!!first}
                  scope={`${ids.join()} ${after}`}
                  slip={
                    changed?.corrected
                      ? {
                          id: changed.line.id,
                          node: (
                            <div className="obj-slip mx-2 flex flex-wrap items-center justify-between">
                              <div>
                                <strong>
                                  {changed.corrected.amount >
                                  changed.line.amount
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
                          ),
                        }
                      : null
                  }
                />
              ) : (
                <EmptyState
                  variant="lock"
                  title={C.empty}
                  action={
                    none ? (
                      <Button onClick={() => sheet.show("new")}>{C.add}</Button>
                    ) : undefined
                  }
                />
              )}
            </div>
            {tray}
            {stopped}
          </div>
          <div
            ref={list}
            data-follows-pocket=""
            className="min-w-0 max-large:order-2"
          >
            {section(C.until(longDay(v.end)), soon, due)}
            {section(C.later, later)}
          </div>
        </div>
      </RowFades>
      {form && sheet.shown ? (
        <form.SubscriptionForm
          key={sheet.round}
          open={sheet.open}
          view={v}
          target={sheet.shown}
          close={sheet.close}
        />
      ) : null}
    </div>
  );
}
