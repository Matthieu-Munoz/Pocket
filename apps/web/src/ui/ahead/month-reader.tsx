"use client";
// ahead.pocket.read: one adjustable control over a row of months. Tap,
// drag or the arrow keys read a month (`reader-keys`); a drag that turns
// vertical gives the page back its scroll. Its own module so Rapports
// (reports.chart.select-a-month) reuses it without À venir's pocket.
import type { ReactNode, Ref } from "react";
import { useRef } from "react";
import { cx } from "@/ui/system/cx";
import { readerKey, readerPoint } from "./reader-keys";

export function Reader({
  ref,
  count,
  label,
  index,
  value,
  onRead,
  onDone,
  clear,
  all = false,
  children,
  className,
}: {
  ref?: Ref<HTMLDivElement>;
  /** How many months. */
  count: number;
  label: string;
  /** The month read; null: all of them (with `all`). */
  index: number | null;
  value: string;
  onRead: (i: number) => void;
  /** A month was read and nothing holds the reader any more: a key, or the
   * finger or button that read it, lifted or taken by the browser. */
  onDone?: () => void;
  /** Back to where the reader rests: the month read again, Escape. */
  clear?: () => void;
  /** Rapports: a place past the last month reads all of them (`clear`). */
  all?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const drag = useRef<{
    x: number;
    y: number;
    initial: number | null;
    moved: boolean;
  } | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));
  function point(el: HTMLElement, x: number) {
    const box = el.getBoundingClientRect();
    return clamp(Math.floor(((x - box.left) * count) / box.width));
  }
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={all ? count : count - 1}
      aria-valuenow={index ?? count}
      aria-valuetext={value}
      className={cx(
        "relative cursor-ew-resize touch-pan-y select-none rounded-small",
        className,
      )}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (clear) {
            // Consume this Escape before clearing. The page may then
            // enable its own Escape handler (e.g. to discard a trial).
            e.preventDefault();
            e.stopPropagation();
            clear();
          }
          return;
        }
        const to = readerKey(e.key, index, count, { all });
        if (to === undefined) return;
        e.preventDefault();
        if (to === null) clear?.();
        else {
          onRead(to);
          onDone?.();
        }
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
        if (!d.moved) return;
        const to = readerPoint(point(e.currentTarget, e.clientX), {
          index,
          initial: d.initial,
          moved: true,
          canClear: false,
          all,
        });
        if (typeof to === "number") onRead(to);
      }}
      onPointerCancel={() => {
        if (drag.current?.moved) onDone?.();
        drag.current = null;
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const to = readerPoint(point(e.currentTarget, e.clientX), {
          index,
          initial: d.initial,
          moved: d.moved,
          canClear: clear !== undefined,
          all,
        });
        if (to === "clear") clear?.();
        else {
          if (to !== undefined) onRead(to);
          onDone?.();
        }
      }}
    >
      {children}
    </div>
  );
}
