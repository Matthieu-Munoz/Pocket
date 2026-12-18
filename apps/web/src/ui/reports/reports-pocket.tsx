"use client";
import {
  REPORTS_COPY as C,
  capitalize,
  type MonthKey,
  monthWord,
  type RapportsView,
} from "@pocket/shared";
import { useEffect, useRef } from "react";
import { closeHref } from "@/ui/close/close-view";
import { percent } from "@/ui/objects/look";
import { PocketClose } from "@/ui/objects/pocket-close";
import { Pocket } from "@/ui/objects/pocket-pager";
import { TotalFigure } from "@/ui/objects/total-figure";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import {
  columnLabels,
  pocketWords,
  readerKey,
  readerTap,
} from "./reports-view";

/** reports.month.change-the-breakdown-month: a length eases from where it is painted. */
export const GROW =
  "motion-safe:duration-(--budget-plan) motion-safe:ease-(--easing-standard-spatial-default)";

/**
 * The lock's pocket (rapports/app.js `pocket()`): what was saved, one
 * sentence, then one column per month, which are the page's one control
 * (`reports.chart.select-a-month`). A month to close waits in its mouth.
 */
export function ReportsPocket({
  view,
  onRead,
}: {
  view: RapportsView;
  onRead: (month: MonthKey | null) => void;
}) {
  const words = pocketWords(view);
  const reader = useRef<HTMLDivElement>(null);
  const { columns, reading } = view;
  const at = reading ? columns.findIndex((c) => c.month === reading) : -1;
  const index = at < 0 ? null : at;
  const read = (i: number | null) =>
    onRead(i === null ? null : (columns[i]?.month ?? null));
  const back = () => {
    onRead(null);
    reader.current?.focus({ preventScroll: true });
  };
  // Escape comes back to all of them from anywhere on the page, a sheet aside.
  useEffect(() => {
    if (reading === null) return;
    function leave(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        onRead(null);
    }
    document.addEventListener("keydown", leave);
    return () => document.removeEventListener("keydown", leave);
  }, [onRead, reading]);

  const max = Math.max(1, ...columns.map((c) => c.saved + c.sent + c.ghost));
  const labels = columnLabels(columns);
  // At 200 % zoom the short names don't fit side by side: initials.
  const initials = columnLabels(columns, true);
  const slip = view.toClose ? (
    <div className="obj-slip mx-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <strong>{C.toClose(capitalize(monthWord(view.toClose)))}</strong>
        <p>{C.countsAfter}</p>
      </div>
      <Button variant="tonal" size="object" href={closeHref(view.toClose)}>
        {C.close}
      </Button>
    </div>
  ) : null;
  return (
    <Pocket
      slips={slip}
      pages={[
        {
          id: "saved",
          name: words.label,
          content: (
            // The lock's pocket closes 34px under its key.
            <div className="relative px-pocket-inset pt-4 pb-2">
              <p className="pe-10 text-object-name">{words.label}</p>
              {reading !== null ? (
                <PocketClose label={C.backToAll} onClick={back} />
              ) : null}
              <TotalFigure amount={words.amount} tone="ink" tabular />
              <p className="min-h-6 text-object-label-loose text-brand-pencil">
                {words.sentence}
              </p>
              <MonthReader
                ref={reader}
                count={columns.length}
                index={index}
                value={words.value}
                onRead={read}
              >
                <div aria-hidden className="flex h-32">
                  {columns.map((c, i) => (
                    <span
                      key={c.month}
                      data-column={c.month}
                      className={cx(
                        "flex flex-1 flex-col px-0.5 motion-safe:transition-opacity motion-safe:duration-(--duration-effects-fast)",
                        index !== null && i !== index && "opacity-50",
                      )}
                    >
                      <span className="flex min-h-0 flex-1 flex-col justify-end">
                        <Part
                          height={c.ghost / max}
                          className="mb-0.5 rounded-t-small bg-on-brand/24"
                        />
                        <Part
                          height={c.sent / max}
                          className="mb-0.5 rounded-t-small bg-hero-swipe"
                        />
                        <Part
                          height={c.saved / max}
                          className={cx(
                            "rounded-extra-small bg-on-brand/85",
                            !c.sent && !c.ghost && "rounded-t-small",
                          )}
                        />
                      </span>
                    </span>
                  ))}
                </div>
                <div aria-hidden className="mt-1 flex">
                  {columns.map((c, i) => (
                    <span
                      key={c.month}
                      className={cx(
                        "flex-1 text-center text-object-caption whitespace-nowrap",
                        i === index
                          ? "font-semibold text-on-brand"
                          : "text-brand-pencil",
                      )}
                    >
                      <span className="max-narrow:hidden">{labels[i]}</span>
                      <span className="hidden max-narrow:inline">
                        {initials[i]}
                      </span>
                    </span>
                  ))}
                </div>
              </MonthReader>
              <p className="flex min-h-6.5 items-center gap-1.75 pt-1.5 text-object-detail text-brand-pencil">
                {words.key ? (
                  <>
                    <span className="size-3 flex-none rounded-extra-small bg-hero-swipe" />
                    {words.key}
                  </>
                ) : null}
              </p>
            </div>
          ),
        },
      ]}
    />
  );
}

/** One part of a column; nothing drawn at 0. */
function Part({ height, className }: { height: number; className: string }) {
  if (height <= 0) return null;
  return (
    <span
      className={cx(
        "block w-full flex-none motion-safe:transition-[height]",
        GROW,
        className,
      )}
      style={{ blockSize: percent(height) }}
    />
  );
}

/**
 * The columns as one slider named _Mois_: tap, drag or the arrow keys read
 * a month; the same month again, End or past the last comes back to all
 * (`readerKey`, `readerTap`). Its value is `count` while all are read.
 */
function MonthReader({
  ref,
  count,
  index,
  value,
  onRead,
  children,
}: {
  ref: React.Ref<HTMLDivElement>;
  count: number;
  index: number | null;
  value: string;
  onRead: (i: number | null) => void;
  children: React.ReactNode;
}) {
  const drag = useRef<{
    x: number;
    y: number;
    was: number | null;
    moved: boolean;
  } | null>(null);
  const at = (el: HTMLElement, x: number) => {
    const box = el.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(count - 1, Math.floor(((x - box.left) * count) / box.width)),
    );
  };
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={C.reader}
      aria-valuemin={0}
      aria-valuemax={count}
      aria-valuenow={index ?? count}
      aria-valuetext={value}
      className="mt-3.5 cursor-pointer touch-pan-y rounded-small select-none"
      onKeyDown={(e) => {
        const to = readerKey(e.key, index, count);
        if (to === undefined || (e.key === "Escape" && index === null)) return;
        e.preventDefault();
        if (e.key === "Escape") e.stopPropagation();
        onRead(to);
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, was: index, moved: false };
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
        if (!d.moved && Math.abs(e.clientX - d.x) <= 6) return;
        d.moved = true;
        const i = at(e.currentTarget, e.clientX);
        if (i !== index) onRead(i);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d || d.moved) return;
        onRead(readerTap(d.was, at(e.currentTarget, e.clientX)));
      }}
    >
      {children}
    </div>
  );
}
