"use client";

import { type AccountPathView, type IsoDate, pathScale } from "@pocket/shared";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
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
 * How one account gets from today's balance to the end of its month
 * (pocket-objects § Account path): one button that opens its sheet. With
 * `onReadDay` (Comptes) the card isn't a button; the drawing reads a day
 * with a finger, a mouse or the arrow keys, and `view.points` may start
 * before today.
 */
export function AccountPath({
  view,
  onOpen,
  onReadDay,
}: {
  view: AccountPathView;
  onOpen?: () => void;
  onReadDay?: (day: IsoDate) => void;
}) {
  const { points, zero } = pathScale(view.points, SIZE);
  const steps = stepsOf(points);
  const days = [...new Set(view.points.map((p) => p.day))];
  const card = (
    <>
      <span className="flex flex-wrap items-start justify-between gap-x-3 px-3.5 pt-3.25">
        <span className="flex min-w-0 items-center gap-1.75 text-[0.9375rem]/[1.25rem] font-medium wrap-anywhere">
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
        <span className="block px-3.5 pt-0.5 text-[0.875rem]/[1.25rem] font-medium">
          {view.belowZero}
        </span>
      ) : null}
      {/* Its own height under the words, which push it down as they grow. */}
      <span className="block h-path-line shrink-0" />
      <svg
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
          <path
            d={`M0 ${zero.toFixed(1)}H${SIZE.width}`}
            fill="none"
            className="stroke-on-surface"
            strokeWidth="1"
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
      <span className="absolute inset-x-3.5 bottom-2.25 flex justify-between gap-3 num-ink text-[0.8125rem]/[1rem] font-medium text-pencil">
        <span>{view.from}</span>
        <span>{view.to}</span>
      </span>
    </>
  );
  const box =
    "obj-path flex w-full flex-col justify-between text-start text-on-surface";
  if (onReadDay)
    return (
      <div
        className={cx(
          box,
          // The slider is the whole drawing: the card shows its focus.
          "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
        )}
      >
        {card}
        <input
          type="range"
          min={0}
          max={Math.max(0, days.length - 1)}
          defaultValue={0}
          aria-label={view.spoken}
          className="absolute inset-x-0 bottom-0 h-path-line w-full cursor-pointer opacity-0"
          onChange={(event) => {
            const day = days[Number(event.target.value)];
            if (day) onReadDay(day);
          }}
        />
      </div>
    );
  return (
    <button
      type="button"
      className={box}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <Spoken name={view.spoken}>{card}</Spoken>
    </button>
  );
}
