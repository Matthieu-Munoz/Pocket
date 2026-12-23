"use client";

import { type AccountPathView, formatMoney, pathScale } from "@pocket/shared";
import { useLayoutEffect, useRef } from "react";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { swapFade } from "@/ui/system/web-motion";
import { iconOf, PENCIL } from "./look";
import { Spoken } from "./spoken";

// The drawing's own units; it stretches to the card, its line doesn't.
const SIZE = { width: 358, height: 112, top: 6, bottom: 40 } as const;

/** The steps: across to the next point, then to its balance. */
export function stepsOf(points: readonly { x: number; y: number }[]): string {
  const [first, ...next] = points;
  if (!first) return "";
  const n = (value: number) => value.toFixed(1);
  return `M${n(first.x)} ${n(first.y)}${next
    .map(({ x, y }) => `H${n(x)}V${n(y)}`)
    .join("")}`;
}

/**
 * Where the zero line's _0 €_ sits (D16.12): at the start, on the side away
 * from where the path starts, so the path never crosses it; under the line
 * when there is no room above it.
 */
export function zeroLabel(
  zero: number,
  first: { y: number } | undefined,
  size: { height: number },
  room = 16,
): { top: string } | { bottom: string } {
  const above = (first?.y ?? size.height) >= zero && zero >= room;
  const at = (zero / size.height) * 100;
  return above
    ? { bottom: `${(100 - at).toFixed(1)}%` }
    : { top: `${at.toFixed(1)}%` };
}

/**
 * How one account gets from today's balance to the end of its month
 * (pocket-objects § Account path): one button that opens its sheet.
 */
export function AccountPath({
  view,
  onOpen,
}: {
  view: AccountPathView;
  onOpen?: () => void;
}) {
  const { points, zero } = pathScale(view.points, SIZE);
  const steps = stepsOf(points);
  // Its steps have no way from one to the other: a new path fades in over the
  // one it replaces, as its amount does.
  const line = useRef<SVGSVGElement>(null);
  const was = useRef<{ drawn: string; copy: Element } | null>(null);
  const drawn = `${steps} ${zero}`;
  // On screen, or back on it: the path as it is now, at rest.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows
  useLayoutEffect(() => {
    if (line.current)
      was.current = { drawn, copy: line.current.cloneNode(true) as Element };
  }, []);
  useLayoutEffect(() => {
    const el = line.current;
    const before = was.current;
    if (!el || before?.drawn === drawn) return;
    was.current = { drawn, copy: el.cloneNode(true) as Element };
    if (before) swapFade(el, before.copy);
  }, [drawn]);
  const card = (
    <>
      <span className="flex flex-wrap items-start justify-between gap-x-3 px-3.5 pt-3.25">
        <span className="flex min-w-0 items-center gap-1.75 text-object-label font-medium wrap-anywhere">
          <Icon name={iconOf(view.icon)} size={20} />
          {view.name}
        </span>
        <span
          className={cx(PENCIL.path, "ms-auto mt-0.75")}
          // Large text: it steps down rather than leave its card.
          style={{
            fontSize: `min(var(--text-amount-path), calc((100cqi - 1.75rem) / ${(view.planned.length * 0.62).toFixed(2)}))`,
          }}
        >
          <CrossFade quiet text={view.planned} align="end" />
        </span>
      </span>
      {view.belowZero ? (
        <span className="block px-3.5 pt-0.5 text-object-detail/5 font-medium">
          {view.belowZero}
        </span>
      ) : null}
      {/* Its own height under the words, which push it down as they grow. */}
      <span className="block h-path-line shrink-0" />
      <svg
        ref={line}
        viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 h-path-line w-full"
      >
        <path
          d={`${steps}V${SIZE.height}H0Z`}
          className="fill-path-line opacity-16"
        />
        {zero !== null ? (
          // Soft and dotted, in pencil: a mark, not a rule (D16.12, FH-08).
          <path
            d={`M0 ${zero.toFixed(1)}H${SIZE.width}`}
            fill="none"
            className="stroke-pencil-line"
            strokeWidth="1.5"
            strokeDasharray="1 4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        <path
          d={steps}
          fill="none"
          className="stroke-path-line"
          strokeWidth="2.5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {zero !== null ? (
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-path-line">
          <span
            className="absolute start-3.5 num-ink text-object-caption font-medium text-pencil"
            style={zeroLabel(zero, points[0], SIZE)}
          >
            {formatMoney(0)}
          </span>
        </span>
      ) : null}
      <span className="absolute inset-x-3.5 bottom-2.25 flex justify-between gap-3 num-ink text-object-caption font-medium text-pencil">
        <span>{view.from}</span>
        <span>{view.to}</span>
      </span>
    </>
  );
  return (
    <button
      type="button"
      className="obj-path flex w-full flex-col justify-between text-start text-on-surface"
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <Spoken name={view.spoken}>{card}</Spoken>
    </button>
  );
}
