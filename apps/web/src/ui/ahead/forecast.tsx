"use client";
import {
  type FutureAction,
  formatMoney,
  formatMonth,
  type MonthKey,
  monthWord,
  OUTLOOK_COPY,
  type PaidOnce,
  SUBSCRIPTIONS_COPY,
} from "@pocket/shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useRun } from "@/ui/close/months-store";
import { OneSlip, type Slip } from "@/ui/close/slip-glide";
import { tried } from "@/ui/discover/tried";
import { PocketClose } from "@/ui/objects/pocket-close";
import { Pocket } from "@/ui/objects/pocket-pager";
import { SheetError } from "@/ui/objects/sheet-error";
import { TotalFigure } from "@/ui/objects/total-figure";
import { MoneyInText, moneyInTextParts } from "@/ui/pocket/money-text";
import { BarFill } from "@/ui/system/bar-fill";
import { cx } from "@/ui/system/cx";
import { DisclosurePanel } from "@/ui/system/disclosure";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { AHEAD_WEB_COPY } from "./copy";
import { Reader } from "./month-reader";

// Its own module so a skeleton can draw it without the pocket's code
// (e2e/first-load.spec.ts).
export { ForecastHeader } from "./forecast-header";
export { Reader } from "./month-reader";

export function useFutureSave() {
  const run = useRun();
  const snackbar = useSnackbar();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Runs a write; what it answers is its snackbar, with _Annuler_. */
  async function attempt(
    write: () => Promise<{
      message: string;
      undo: (() => Promise<unknown>) | null;
    }>,
    done?: () => void,
    undone?: () => void,
  ) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const { message, undo } = await write();
      done?.();
      if (undo)
        snackbar.show(message, {
          label: AHEAD_WEB_COPY.undo,
          onAction: () => {
            void undo()
              .then(undone)
              .catch((e) => snackbar.show(apiErrorMessage(e)));
          },
        });
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  /** `done` once it is written, `undone` once its _Annuler_ is. */
  const save = (action: FutureAction, done?: () => void, undone?: () => void) =>
    attempt(
      async () => {
        const { message, undo } = await run<"future.save">({
          type: "future.save",
          action,
        });
        return {
          message,
          undo:
            undo &&
            (() => run<"future.save">({ type: "future.save", action: undo })),
        };
      },
      done,
      undone,
    );
  /** _Juste cette fois_: the month takes what was paid, the price stays. */
  const keepPrice = ({ lineId, month, amount, was }: PaidOnce) =>
    attempt(async () => {
      const row = await run<"lineOverride.put">({
        type: "lineOverride.put",
        lineId,
        month,
        body: { amount },
        requireOpen: true,
      });
      tried("month");
      // Only over what this wrote: a change made since stays.
      const target = {
        lineId,
        month,
        expected: row,
        requireOpen: true,
      } as const;
      return {
        message: SUBSCRIPTIONS_COPY.justOnce,
        undo: () =>
          was === null
            ? run<"lineOverride.delete">({
                type: "lineOverride.delete",
                ...target,
              })
            : run<"lineOverride.put">({
                type: "lineOverride.put",
                ...target,
                body: { amount: was },
              }),
      };
    });
  return {
    save,
    keepPrice,
    busy,
    reset: () => setError(""),
    /** `apiErrorMessage` of the last failed save, or "" (`SaveError`). */
    message: error,
  };
}

/** _**8 193,21 €** de marge d'ici là_: À venir's lock sets the amount at 600. */
function MarginNote({ text }: { text: string }) {
  return moneyInTextParts(text).map((part) =>
    part.money ? (
      <b key={part.text} className="font-semibold">
        <MoneyInText text={part.text} />
      </b>
    ) : (
      part.text
    ),
  );
}

type Chart = {
  columns: { month: MonthKey; value: number; yellow: number }[];
  amount: number;
  label: string;
  note: string;
  caption?: string;
  selectedSaving?: boolean;
};
export function ForecastPocket({
  chart,
  index,
  onRead,
  slip,
  discovery,
  animate = false,
  scope,
}: {
  chart: Chart;
  index: number | null;
  onRead: (index: number | null) => void;
  /** The one slip in its mouth; settled here, it goes down into the pocket. */
  slip?: Slip | null;
  /** À venir's discovery slip, in its place while there is none. */
  discovery?: ReactNode;
  animate?: boolean;
  /** What the person tries (Abonnements): the columns move when it changes. */
  scope?: string;
}) {
  const { columns, label, amount, note, caption } = chart;
  const ahead = columns.length === 13;
  const max = Math.max(
    1,
    ...columns.map((c) => Math.max(0, c.value) + c.yellow),
  );
  const at = index ?? (ahead ? 12 : 0);
  useEffect(() => {
    if (index === null) return;
    function clearReading(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        // Focus may have left the reader. Still clear only the month.
        e.preventDefault();
        e.stopPropagation();
        onRead(null);
      }
    }
    document.addEventListener("keydown", clearReading);
    return () => document.removeEventListener("keydown", clearReading);
  }, [onRead, index]);
  return (
    <OneSlip slip={slip ?? null}>
      {(slips) => (
        <Pocket
          slips={slips ?? discovery}
          pages={[
            {
              name: label,
              id: "forecast",
              content: (
                // The lock's year pocket closes 34px under its axis; À venir's
                // months keep 8px more off the pocket's curve (FV-12).
                <div
                  className={cx(
                    "px-pocket-inset pt-4",
                    ahead ? "mb-0.5" : "-mb-1.5",
                  )}
                >
                  <p className="pe-10 text-object-name wrap-anywhere">
                    {label}
                  </p>
                  <Reveal show={index !== null} fade>
                    <PocketClose
                      label={OUTLOOK_COPY.backToAll}
                      onClick={() => onRead(null)}
                    />
                  </Reveal>
                  <TotalFigure
                    amount={amount}
                    animate={animate && index === null}
                  />
                  <p className="mt-0.5 min-h-6 text-object-label-loose">
                    {(ahead && columns.some((c) => c.value) && index !== 0) ||
                    (!ahead &&
                      (index === null
                        ? columns.some((c) => c.yellow)
                        : chart.selectedSaving)) ? (
                      <span className="me-2 inline-block size-3 rounded-extra-small bg-hero-swipe" />
                    ) : null}
                    {ahead ? (
                      <MarginNote text={note} />
                    ) : (
                      <MoneyInText text={note} />
                    )}
                  </p>
                  <Reader
                    label={OUTLOOK_COPY.monthByMonth}
                    index={at}
                    value={[label, formatMoney(amount), note, caption]
                      .filter(Boolean)
                      .join(", ")}
                    count={columns.length}
                    onRead={onRead}
                    clear={index === null ? undefined : () => onRead(null)}
                    className="mt-3"
                  >
                    <div aria-hidden className="flex h-28 gap-0.75">
                      {columns.map((c, i) => (
                        <div
                          key={c.month}
                          className={cx(
                            "flex h-full flex-1 flex-col justify-end transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
                            index !== null && i !== index && "opacity-40",
                          )}
                        >
                          <BarFill
                            big
                            scope={scope}
                            className="block w-full rounded-t-extra-small bg-hero-swipe"
                            style={{
                              // Never a speck: at least 4px tall (D16.3).
                              height:
                                c.yellow > 0
                                  ? `max(4px, ${(100 * c.yellow) / max}%)`
                                  : "0%",
                            }}
                          />
                          <BarFill
                            big
                            scope={scope}
                            className={cx(
                              "block w-full rounded-extra-small bg-on-brand/85",
                              c.yellow > 0 && "border-t-2 border-brand",
                            )}
                            style={{
                              height: `${(100 * Math.max(0, c.value)) / max}%`,
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    {/* The blank keeps À venir's two axis months apart at 195px;
                    Abonnements' twelve initials share the row by flex-1
                    alone (a gap made them 197px wide in 123px there). */}
                    <div
                      aria-hidden
                      className={cx(
                        "mt-1 flex justify-between",
                        ahead && "gap-x-2",
                        "text-object-caption opacity-90",
                      )}
                    >
                      {ahead
                        ? caption || (
                            <>
                              <span>
                                {columns[0] && monthWord(columns[0].month)}
                              </span>
                              <span>
                                {columns[12] &&
                                  formatMonth(columns[12].month, "long")}
                              </span>
                            </>
                          )
                        : columns.map((c) => (
                            <span
                              className="flex-1 text-center uppercase"
                              key={c.month}
                            >
                              {monthWord(c.month)[0]}
                            </span>
                          ))}
                    </div>
                  </Reader>
                </div>
              ),
            },
          ]}
        />
      )}
    </OneSlip>
  );
}

/** A failed save in its sheet or its tray (RW4), opened and closed in place. */
export function SaveError({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <Reveal show={Boolean(message)} className={className}>
      <SheetError message={message} onRetry={onRetry} />
    </Reveal>
  );
}

/** The card an opened bar becomes the head of: its fill fades (as Home's bars). */
export const barCard = (open: boolean) =>
  cx(
    "mb-2 rounded-small transition-colors duration-(--duration-effects-default) ease-(--easing-effects-default)",
    open && "bg-slip",
  );

/**
 * A bar's outline fades in and out: off, it is there unseen, but not in
 * system colours, which would draw it. The focus ring takes its place at once.
 */
export const barRing = (on: string | false) =>
  cx(
    "not-focus-visible:transition-[outline-color] not-focus-visible:duration-(--duration-effects-default) not-focus-visible:ease-(--easing-effects-default)",
    on ||
      "not-focus-visible:not-forced-colors:outline-2 not-focus-visible:not-forced-colors:outline-transparent",
  );

/** What a bar opens on. */
export function BarDetails({
  open,
  still,
  children,
}: {
  open: boolean;
  still?: boolean;
  children: ReactNode;
}) {
  return (
    <DisclosurePanel open={open} still={still}>
      <div className="p-3">{children}</div>
    </DisclosurePanel>
  );
}
