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
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { IconButton } from "@/ui/system/icon-button";
import { useSnackbar } from "@/ui/system/snackbar";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { AHEAD_WEB_COPY } from "./copy";

export function ForecastHeader({
  title,
  action,
  onClick,
}: {
  title: string;
  action: string;
  onClick?: () => void;
}) {
  return (
    <TopAppBar
      title={title}
      back={{ href: "/plan", label: OUTLOOK_COPY.back }}
      actions={
        onClick ? (
          <>
            {/* Icon only on a phone narrower than compact-small (390px). */}
            <span className="compact-small:hidden">
              <IconButton
                variant="tonal"
                label={action}
                icon="add"
                onClick={onClick}
              />
            </span>
            <span className="max-compact-small:hidden">
              <Button
                variant="tonal"
                icon="add"
                size="object"
                onClick={onClick}
              >
                {action}
              </Button>
            </span>
          </>
        ) : null
      }
    />
  );
}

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

export function Reader({
  months,
  label,
  index,
  value,
  onRead,
  clear,
  children,
  className,
}: {
  months: MonthKey[];
  label: string;
  index: number;
  value: string;
  onRead: (i: number) => void;
  clear?: () => void;
  children: ReactNode;
  className?: string;
}) {
  const drag = useRef<{
    x: number;
    y: number;
    initial: number;
    moved: boolean;
  } | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(months.length - 1, i));
  function point(el: HTMLElement, x: number) {
    const box = el.getBoundingClientRect();
    return clamp(Math.floor(((x - box.left) * months.length) / box.width));
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={months.length - 1}
      aria-valuenow={index}
      aria-valuetext={value}
      className={cx(
        "relative cursor-ew-resize touch-pan-y select-none rounded-small",
        className,
      )}
      onKeyDown={(e) => {
        const target = (
          {
            ArrowLeft: index - 1,
            ArrowRight: index + 1,
            ArrowUp: index + 1,
            ArrowDown: index - 1,
            Home: 0,
            End: months.length - 1,
          } as Record<string, number>
        )[e.key];
        if (target !== undefined) {
          e.preventDefault();
          onRead(clamp(target));
        } else if (e.key === "Escape") clear?.();
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          moved: false,
          initial: index,
        };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !e.isPrimary) return;
        if (
          !d.moved &&
          Math.abs(e.clientY - d.y) > 8 &&
          Math.abs(e.clientY - d.y) > Math.abs(e.clientX - d.x)
        ) {
          drag.current = null;
          return;
        }
        if (Math.abs(e.clientX - d.x) > 5) d.moved = true;
        if (d.moved) onRead(point(e.currentTarget, e.clientX));
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const i = point(e.currentTarget, e.clientX);
        if (!d.moved && clear && i === d.initial) clear();
        else onRead(i);
      }}
    >
      {children}
    </div>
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
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        onRead(null);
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
            // The lock's year pocket closes 34px under its axis.
            <div className="-mb-1.5 px-pocket-inset pt-4">
              <p className="pe-10 text-object-name">{label}</p>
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
              <p className="mt-2 min-h-6 text-object-label-loose tabular">
                {(ahead && columns.some((c) => c.value) && index !== 0) ||
                (!ahead &&
                  (index === null
                    ? columns.some((c) => c.yellow)
                    : chart.selectedSaving)) ? (
                  <span className="me-2 inline-block size-3 rounded-extra-small bg-hero-swipe" />
                ) : null}
                {note}
              </p>
              <Reader
                label={OUTLOOK_COPY.monthByMonth}
                index={at}
                value={[label, formatMoney(amount), note, caption]
                  .filter(Boolean)
                  .join(", ")}
                months={columns.map((c) => c.month)}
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
                        style={{ height: `${(100 * c.yellow) / max}%` }}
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
