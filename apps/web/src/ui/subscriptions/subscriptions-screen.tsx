"use client";
import {
  SUBSCRIPTIONS_COPY as C,
  dayOrdinal,
  formatDayMonth,
  formatMoney,
  formatMonth,
  type Id,
  longDay,
  monthName,
  monthOf,
  type Renewal,
  type Renewals,
  renewalChoices,
  renewals,
  trial,
  withDe,
} from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { useBundle, useToday } from "@/local/react";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import {
  ForecastHeader,
  ForecastPocket,
  Reveal,
  useFutureSave,
} from "@/ui/ahead/forecast";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { groupVars, iconOf, percent } from "@/ui/objects/look";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { Tray } from "@/ui/objects/tray";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { useDialogGuard } from "@/ui/system/form-feedback";
import { Icon } from "@/ui/system/icon";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { SCREEN_COPY } from "./copy";
import { knownBill } from "./known-bill";
import { SubscriptionsSkeleton } from "./subscriptions-skeleton";

export function SubscriptionList() {
  const today = useToday();
  const view = useBundle((state) => renewals(state, today), [today]);
  return view ? <SubscriptionsScreen view={view} /> : <SubscriptionsSkeleton />;
}

export function SubscriptionsScreen({ view: v }: { view: Renewals }) {
  const [selected, select] = useState<number | null>(null);
  const [ids, tryIds] = useState<Id[]>([]);
  const [after, setAfter] = useState(false);
  const [open, expand] = useState<Id | null>(null);
  const [sheet, edit] = useState<"new" | Id | null>(null);
  const { save, busy, error } = useFutureSave();
  const chart = trial(v, ids, after, selected);
  const { tried, soon, later, due } = chart;
  const first = tried[0];
  const one = tried.length === 1;
  const max = Math.max(1, ...v.rows.map((r) => r.barCost));
  const changed = v.rows.find((r) => r.corrected);
  const reset = () => {
    tryIds([]);
    setAfter(false);
    select(null);
  };
  useEffect(() => {
    if (!first) return;
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape" && selected === null && !sheet) {
        tryIds([]);
        setAfter(false);
      }
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [first, selected, sheet]);
  // The lock's tray (RC10, WP-07): at the foot of the page on a phone, the
  // dock out of its way; from 1200 under the pocket, in the flow.
  const tray = first ? (
    <div
      data-plan-detail=""
      data-full-screen-form=""
      className="contents max-large:order-4"
    >
      <Tray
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
                onChange: (x) => setAfter(x === "after"),
              }
            : undefined
        }
        note={C.cancelReminder(tried.length)}
        primary={
          <Button
            loading={busy}
            onClick={() =>
              save(chart.stop, () => {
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
    </div>
  ) : null;
  function section(title: string, rows: Renewal[], total?: number) {
    return rows.length ? (
      <section className="mb-7">
        <div className="mb-3 flex flex-wrap items-baseline justify-between">
          <h2 className="plan-heading">{title}</h2>
          {total !== undefined ? (
            <strong className="num-pencil">{formatMoney(total)}</strong>
          ) : null}
        </div>
        {rows.map((r) => {
          const { line: l } = r;
          const active = open === l.id;
          const testing = ids.includes(l.id);
          const yearly = l.frequency === "yearly";
          return (
            <div
              key={l.id}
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
                onClick={() => expand(active ? null : l.id)}
              >
                {!testing ? (
                  <span
                    className="obj-level opacity-80"
                    style={{ inlineSize: percent(r.barCost / max) }}
                  />
                ) : null}
                <Icon name={iconOf(r.icon)} size={20} />
                <span className="flex min-w-0 flex-1 basis-22 flex-wrap items-baseline gap-x-2">
                  <strong>{l.name}</strong>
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
                  <small>{r.frequency}</small>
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
                {yearly && !r.final ? (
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
                  {r.final ? (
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
                          tryIds(
                            testing
                              ? ids.filter((x) => x !== l.id)
                              : [...ids, l.id],
                          );
                          select(null);
                          setAfter(false);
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
                  <Button
                    variant="text"
                    size="object"
                    href={`/plan?line=${l.id}&source=subscriptions`}
                  >
                    {C.edit}
                  </Button>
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
      <h2 className="plan-heading">{C.stopped}</h2>
      {v.stopped.map((r) => (
        <div
          className="mt-3 flex items-center justify-between gap-2"
          key={r.line.id}
        >
          <div>
            <strong>{r.line.name}</strong>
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
            {v.rows.length ? (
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
        <SubscriptionForm view={v} target={sheet} close={() => edit(null)} />
      ) : null}
    </div>
  );
}

export function SubscriptionForm({
  view,
  target,
  close,
}: {
  view: Renewals;
  target: Id | "new";
  close: () => void;
}) {
  const row = view.rows.find((r) => r.line.id === target && !r.final);
  const [from] = useState(row?.line.amount ?? 0);
  const start = row ? rawFromCents(row.line.amount) : "";
  const { raw, onRaw, onKey } = useSheetAmount(start);
  const amount = rawCents(raw) ?? 0;
  const [name, setName] = useState("");
  const [yearly, annual] = useState(false);
  const [month, setMonth] = useState(Number(view.today.slice(5, 7)));
  const [day, setDay] = useState(15);
  const [missing, setMissing] = useState(false);
  const [leave, askLeave] = useState(false);
  const { save, busy, error } = useFutureSave();
  const body = useRef<HTMLDivElement>(null);
  // Escape asks before a typed amount or name is lost (like other forms).
  useDialogGuard(body, (raw !== start || name.trim() !== "") && !busy, () =>
    askLeave(true),
  );
  const match = knownBill(view, name);
  const delta = row
    ? (amount - row.line.amount) * (row.perYear / row.line.amount)
    : 0;
  const miss = !amount ? C.missingAmount : !name.trim() ? C.missingName : "";
  const hint =
    missing && miss
      ? miss
      : amount
        ? yearly
          ? `${formatMoney(Math.round(amount / 12))} ${C.perMonthAverageAfter}`
          : C.perYear(formatMoney(amount * 12))
        : "";
  return (
    <ObjectSheet
      open
      title={
        target === "new" ? C.newTitle : C.newPrice(withDe(row?.line.name ?? ""))
      }
      onClose={close}
    >
      <div ref={body} className="grid gap-3 tabular">
        <AmountEntry raw={raw} onRaw={onRaw} />
        {row ? (
          <>
            <p aria-live="polite" className="text-object-detail text-pencil">
              {!amount
                ? ""
                : delta && row.next
                  ? C.fromDate(
                      formatDayMonth(row.next.date),
                      formatMoney(Math.abs(delta)),
                      delta > 0,
                    )
                  : C.currentPrice}
            </p>
            <Button
              loading={busy}
              disabled={!amount || !delta}
              onClick={() =>
                save({ kind: "price", id: row.line.id, from, amount }, close)
              }
            >
              {C.changePrice}
            </Button>
          </>
        ) : target === "new" ? (
          <>
            <PickRows>
              <PickRow label={C.name}>
                <input
                  value={name}
                  autoComplete="off"
                  maxLength={28}
                  placeholder={C.namePlaceholder}
                  onChange={(e) => setName(e.target.value)}
                />
              </PickRow>
              {/* An existing bill joins rather than being made twice: the
                  rest of the form waits (the lock's .pk2 inert). */}
              <div inert={Boolean(match)} className={cx(match && "opacity-40")}>
                <SegmentedButtons
                  plain
                  label={C.frequency}
                  value={yearly ? "year" : "month"}
                  onChange={(x) => annual(x === "year")}
                  options={[
                    { value: "month", label: C.monthly },
                    { value: "year", label: C.yearly },
                  ]}
                  className="my-3"
                />
                <PickRow label={C.day}>
                  <select
                    value={day}
                    onChange={(e) => setDay(Number(e.target.value))}
                  >
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={String(i + 1)} value={i + 1}>
                        {dayOrdinal(i + 1)}
                      </option>
                    ))}
                  </select>
                </PickRow>
                {yearly ? (
                  <PickRow label={C.month}>
                    <select
                      value={month}
                      onChange={(e) => setMonth(Number(e.target.value))}
                    >
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={String(i + 1)} value={i + 1}>
                          {monthName(i + 1, "long")}
                        </option>
                      ))}
                    </select>
                  </PickRow>
                ) : null}
              </div>
            </PickRows>
            {match ? (
              <>
                <p className="text-object-detail text-pencil">
                  {C.inPlan(formatMoney(match.amount), match.dueDay ?? 1)}
                </p>
                <Button
                  disabled={busy}
                  onClick={() => save({ kind: "attach", id: match.id }, close)}
                >
                  {C.addHere}
                </Button>
              </>
            ) : (
              <>
                <p
                  className="min-h-5 text-object-detail text-pencil"
                  role={missing && miss ? "alert" : undefined}
                >
                  {hint}
                </p>
                <Button
                  loading={busy}
                  onClick={() => {
                    if (miss) {
                      setMissing(true);
                      return;
                    }
                    save(
                      {
                        kind: "new",
                        name,
                        day,
                        amount,
                        annualMonth: yearly ? month : null,
                      },
                      close,
                    );
                  }}
                >
                  {C.addToPlan}
                </Button>
              </>
            )}
          </>
        ) : (
          <p>{SCREEN_COPY.unavailable}</p>
        )}
        {error}
        <SheetKeypad onKey={onKey} />
      </div>
      <DiscardDialog
        open={leave}
        onContinue={() => askLeave(false)}
        onDiscard={() => {
          askLeave(false);
          close();
        }}
      />
    </ObjectSheet>
  );
}
