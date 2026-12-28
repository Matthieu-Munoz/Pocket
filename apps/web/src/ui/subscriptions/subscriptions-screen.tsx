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
  type SubscriptionAction,
  type SubscriptionActionKind,
  type SubscriptionStop,
  subscriptionActions,
  subscriptionRowKey,
  toggleSubscriptionTrial,
  trial,
} from "@pocket/shared";
import Link from "next/link";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useBundle, useToday } from "@/local/react";
import { accountActivity } from "@/ui/accounts/comptes-links";
import {
  BarDetails,
  barCard,
  barRing,
  ForecastHeader,
  ForecastPocket,
  SaveError,
  useFutureSave,
} from "@/ui/ahead/forecast";
import { tried } from "@/ui/discover/tried";
import { groupVars, iconOf, levelFill } from "@/ui/objects/look";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { addressParams } from "@/ui/pocket/address";
import { EmptyState } from "@/ui/pocket/empty-state";
import { hashOfEntry } from "@/ui/pocket/entry";
import { BarFill } from "@/ui/system/bar-fill";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { cameBack } from "@/ui/system/screen-arrival-logic";
import { useSnackbar } from "@/ui/system/snackbar";
import { useBarHold } from "@/ui/system/use-bar-hold";
import { useSheet } from "@/ui/system/use-sheet";
import { useShownMark } from "@/ui/system/use-shown-mark";
import { SCREEN_COPY } from "./copy";
import type { RowMenuAsk } from "./row-menu";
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
// And a row's menu.
const loadMenu = () => import("./row-menu");

type Row = Renewals["rows"][number];

/** A row folds or changes list a little after the write it answers. */
const SETTLES_MS = 600;

/**
 * What was pressed goes with its tray, its open row or its list: the focus
 * goes to that line's row, wherever it is by now. It stays where the person
 * put it meanwhile.
 */
function focusLine(id: Id) {
  const until = performance.now() + SETTLES_MS;
  const move = () => {
    const held = document.activeElement;
    if (!held || held === document.body || held.closest("[inert]"))
      document
        .querySelector<HTMLElement>(
          `[data-line="${id}"]:not([inert]) button[aria-expanded]`,
        )
        ?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    if (performance.now() < until) requestAnimationFrame(move);
  };
  requestAnimationFrame(move);
}

/** The line the address asks to open. */
const askedLine = () =>
  typeof location === "undefined"
    ? null
    : (addressParams("", hashOfEntry()).get("open") as Id | null);

function dropAskedLine(): void {
  if (askedLine())
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
}

/** Where a row's action leads; none for what it does here. */
const actionHref = (kind: SubscriptionActionKind, id: Id) =>
  kind === "edit"
    ? `/plan#line=${id}&source=subscriptions`
    : kind === "operations"
      ? accountActivity({ kind: "line", id })
      : undefined;

export function SubscriptionList() {
  const today = useToday();
  useEffect(() => tried("subscriptions"), []);
  const view = useBundle((state) => renewals(state, today), [today]);
  return view ? <SubscriptionsScreen view={view} /> : <SubscriptionsSkeleton />;
}

export function SubscriptionsScreen({ view: v }: { view: Renewals }) {
  const [selected, select] = useState<number | null>(null);
  const [stop, setStop] = useState<SubscriptionStop | null>(null);
  const ids = stop?.items.map((item) => item.id) ?? [];
  const after = stop?.after ?? false;
  /** `#open=<line>` (Accueil's renewal slip): that row is open on arrival. */
  const asked = () => {
    const id = askedLine();
    return id && subscriptionRowKey(v, id);
  };
  const [open, setOpen] = useState<string | null>(asked);
  const expand = (key: string | null) => {
    setOpen(key);
    dropAskedLine();
  };
  const { list, still, press } = useBarHold<HTMLDivElement>(open);
  const page = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on arrival only
  useEffect(() => {
    const key = asked();
    if (!key) {
      // A line that isn't here: the page from its top, as without one.
      if (askedLine() && !cameBack()) window.scrollTo(0, 0);
      dropAskedLine();
      return;
    }
    setOpen(key);
    const row = page.current?.querySelector<HTMLElement>(
      `[data-bar="${CSS.escape(key)}"]`,
    );
    row
      ?.querySelector<HTMLElement>("[aria-expanded]")
      ?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "center" });
  }, []);
  const [menu, setMenu] = useState<RowMenuAsk | null>(null);
  const sheet = useSheet<"new" | Id>();
  const snackbar = useSnackbar();
  // It didn't come: say so, and leave the button ready for another press.
  const form = useLoaded(loadForm, sheet.round, (error) => {
    if (sheet.close()) snackbar.show(apiErrorMessage(error));
  });
  const rowMenu = useLoaded(loadMenu, menu, (error) => {
    if (!menu) return;
    setMenu(null);
    snackbar.show(apiErrorMessage(error));
  });
  const Tray = useLoaded(loadTray, stop, (error) => {
    if (!stop) return;
    reset();
    snackbar.show(apiErrorMessage(error));
  })?.Tray;
  const { save, keepPrice, busy, message } = useFutureSave();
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
  /** What a row's button or its menu does here; the others lead somewhere. */
  function act(kind: SubscriptionActionKind, r: Row | RenewalPayment) {
    if (kind === "price") sheet.show(r.line.id);
    else if (kind === "resume") {
      const back = () => focusLine(r.line.id);
      save({ kind: "resume", id: r.line.id }, back, back);
    } else if (kind === "trial" && "key" in r) {
      setStop(toggleSubscriptionTrial(stop, r));
      select(null);
      expand(null);
      focusLine(r.line.id);
    }
  }
  /** The tray goes, nothing tried: back to the row it was opened from. */
  function giveUp() {
    const id = first?.line.id;
    reset();
    if (id) focusLine(id);
  }
  function stopTried() {
    const id = first?.line.id;
    if (!stop || !id) return;
    save(
      stop,
      () => {
        reset();
        expand(null);
        focusLine(id);
      },
      () => focusLine(id),
    );
  }
  const askMenu =
    (r: Row | RenewalPayment, actions: SubscriptionAction[]) =>
    (event: MouseEvent<HTMLElement>) => {
      if (!actions.length) return;
      // The browser's own stays away at once, before this one is fetched.
      event.preventDefault();
      const { clientX, clientY, currentTarget } = event;
      setMenu({
        name: r.line.name,
        at: { clientX, clientY, currentTarget },
        actions,
        href: (kind) => actionHref(kind, r.line.id),
        act: (kind) => act(kind, r),
      });
    };
  /** What was paid since the first payment, which it opens (PL-76). */
  const history = (r: Row) => (
    <>
      {r.since ? (
        <p className="text-object-detail text-pencil">
          <Link
            href={accountActivity({ kind: "line", id: r.line.id })}
            prefetch={false}
            className="touch-target rounded-small hover:underline"
          >
            {C.paidSince(
              formatMoney(r.paid),
              formatMonth(monthOf(r.since), "long"),
              false,
            )}
            <Icon
              name="chevron_right"
              size={18}
              className="ms-0.5 inline-block align-text-bottom"
            />
          </Link>
        </p>
      ) : null}
      {r.previous ? (
        <p className="text-object-detail text-pencil">
          {C.was(formatMoney(r.previous), formatMoney(r.line.amount))}
        </p>
      ) : null}
    </>
  );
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
  const trayShown = Boolean(first && stop && Tray);
  const trayMark = useRef<HTMLDivElement>(null);
  const mark = useShownMark(trayMark, "data-plan-detail", trayShown);
  const tray = (
    <Reveal
      show={trayShown}
      className="max-large:-mx-4 max-large:order-4 max-large:mt-4.5 max-large:[--reveal-gap:--spacing(11.5)] large:[--reveal-gap:--spacing(4)] max-large:[@media(min-height:28.0625rem)]:sticky max-large:bottom-0 max-large:z-(--z-sticky)"
    >
      {first && stop && Tray ? (
        <div ref={trayMark} {...mark} data-full-screen-form="">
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
                onClick={stopTried}
              >
                {C.stopAll(tried.length, first.line.name)}
              </Button>
            }
            secondary={
              <Button variant="text" onClick={giveUp}>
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
          const actions = subscriptionActions(r, testing);
          return (
            <div
              key={r.key}
              data-row=""
              data-bar={r.key}
              data-line={l.id}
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
                onContextMenu={askMenu(r, actions)}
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
                {history(r)}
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
                  {actions.map(({ kind, label }, i) =>
                    kind === "operations" ? null : (
                      <Button
                        key={kind}
                        variant={i ? "text" : "tonal"}
                        size="object"
                        aria-pressed={kind === "trial" ? testing : undefined}
                        href={actionHref(kind, l.id)}
                        onClick={() => act(kind, r)}
                      >
                        {label}
                      </Button>
                    ),
                  )}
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
      {v.stopped.map((r) => {
        const key = r.line.id;
        const active = open === key;
        return (
          <div
            data-row=""
            data-bar={key}
            data-line={key}
            className="mt-3"
            key={key}
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={active}
                onContextMenu={askMenu(r, subscriptionActions(r))}
                onClick={() => {
                  press(key);
                  expand(active ? null : key);
                }}
                className="touch-target min-w-0 flex-1 rounded-small text-start"
              >
                <strong className="wrap-anywhere">{r.line.name}</strong>
                <span className="block text-body-medium text-pencil">
                  {C.perYear(formatMoney(r.perYear))}
                </span>
              </button>
              <Button variant="text" onClick={() => act("resume", r)}>
                {C.resume}
              </Button>
            </div>
            <BarDetails open={active} still={still === key}>
              {history(r)}
              <Button
                variant="text"
                size="object"
                href={actionHref("edit", key)}
              >
                {C.edit}
              </Button>
            </BarDetails>
          </div>
        );
      })}
    </section>
  ) : null;
  const none = !v.rows.length && !v.stopped.length;
  return (
    <div ref={page} className={MONTH_COLUMN}>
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
                              <div className="ms-auto flex flex-wrap justify-end gap-1">
                                {changed.once ? (
                                  <Button
                                    size="object"
                                    variant="text"
                                    onClick={() =>
                                      changed.once && keepPrice(changed.once)
                                    }
                                  >
                                    {C.justOnce}
                                  </Button>
                                ) : null}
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
      {menu && rowMenu ? <rowMenu.default ask={menu} /> : null}
    </div>
  );
}
