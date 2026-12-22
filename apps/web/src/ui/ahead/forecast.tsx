"use client";
import {
  type FutureAction,
  formatMoney,
  formatMonth,
  type MonthKey,
  monthWord,
  OUTLOOK_COPY,
} from "@pocket/shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useRun } from "@/ui/close/months-store";
import { PocketClose } from "@/ui/objects/pocket-close";
import { Pocket } from "@/ui/objects/pocket-pager";
import { SheetError } from "@/ui/objects/sheet-error";
import { TotalFigure } from "@/ui/objects/total-figure";
import { MoneyInText, moneyInTextParts } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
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
  async function save(action: FutureAction, done?: () => void) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const { message, undo } = await run<"future.save">({
        type: "future.save",
        action,
      });
      done?.();
      if (undo)
        snackbar.show(message, {
          label: AHEAD_WEB_COPY.undo,
          onAction: () => {
            void run<"future.save">({
              type: "future.save",
              action: undo,
            }).catch((e) => snackbar.show(apiErrorMessage(e)));
          },
        });
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return {
    save,
    busy,
    reset: () => setError(""),
    /** `apiErrorMessage` of the last failed save, or "". */
    message: error,
    /** The failure in the sheet's own look (RW4); the sheet's button retries. */
    error: error ? <SheetError message={error} /> : null,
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
  slips,
  animate = false,
}: {
  chart: Chart;
  index: number | null;
  onRead: (index: number | null) => void;
  slips?: ReactNode;
  animate?: boolean;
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
  const size =
    "block w-full motion-safe:transition-[height] motion-safe:duration-(--budget-plan) motion-safe:ease-out";
  return (
    <Pocket
      slips={slips}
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
              <p className="pe-10 text-object-name wrap-anywhere">{label}</p>
              {index !== null ? (
                <PocketClose
                  label={OUTLOOK_COPY.backToAll}
                  onClick={() => onRead(null)}
                />
              ) : null}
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
                        "flex h-full flex-1 flex-col justify-end motion-safe:transition-opacity motion-safe:duration-(--duration-effects-fast)",
                        index !== null && i !== index && "opacity-40",
                      )}
                    >
                      <span
                        className={cx(
                          size,
                          "rounded-t-extra-small bg-hero-swipe",
                        )}
                        style={{
                          // Never a speck: at least 4px tall (D16.3).
                          height:
                            c.yellow > 0
                              ? `max(4px, ${(100 * c.yellow) / max}%)`
                              : "0%",
                        }}
                      />
                      <span
                        className={cx(
                          size,
                          "rounded-extra-small bg-on-brand/85",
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
  );
}

export function Reveal({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  return (
    <div className="obj-panel" data-open={open || undefined} inert={!open}>
      <div>
        <div className="p-3">{children}</div>
      </div>
    </div>
  );
}
