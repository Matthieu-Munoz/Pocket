import {
  type Cents,
  type GroupColor,
  OVER_HATCH,
  OVER_SWATCH_CORNER,
  OVER_TAG_PADDING_Y,
  PLAN_MARK,
} from "@pocket/shared";
import type { CSSProperties, ReactNode } from "react";
import { GROUP_COLOR_CLASSES } from "@/ui/plan/group-style";
import { cx } from "@/ui/system/cx";
import { barGeometry } from "./budget-rows";

/** Lengths move on the standard spring, never past their value (06 § Other changes); reduced motion: instant. */
const MOVES =
  "motion-safe:transition-[width,inset-inline-start] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default";

/**
 * `pocket.over` stripes on `pocket.overTrack`, 135° (bottom-left to top-right),
 * 2px lines every 5px (round 2, item 7: `OVER_HATCH`).
 */
const STRIPES: CSSProperties = {
  backgroundImage: `repeating-linear-gradient(${OVER_HATCH.angle}deg, var(--color-over) 0 ${OVER_HATCH.line}px, transparent ${OVER_HATCH.line}px ${OVER_HATCH.period}px)`,
};

/** The plan mark's halo in the page colour, so it stays visible on the hatch. */
const HALO: CSSProperties = {
  boxShadow: `0 0 0 ${PLAN_MARK.halo}px var(--color-surface)`,
};

const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

/**
 * The hatch swatch leading an overspend sentence (_20 € de plus que prévu_):
 * a 12px square of the bar's hatch that ties the sentence to the bar.
 */
export function OverSwatch({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx("inline-block size-3 shrink-0 bg-over-track", className)}
      style={{ ...STRIPES, borderRadius: OVER_SWATCH_CORNER }}
    />
  );
}

/**
 * The year grid's over mark (round 2, item 7): a 4px band of the same ink
 * hatch under a cell's figures. Decorative: the cell's name says _… de plus
 * que prévu_.
 */
export function OverBand({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-over-band=""
      className={cx("block h-1 bg-over-track", className)}
      style={STRIPES}
    />
  );
}

/**
 * The overspend tag: `amount.small` weight 600 in `pocket.over` on
 * `surfaceContainerHigh`, `corner.small`, 1px × 6px. Home's line row:
 * `+20 €` before _sur 60 €_. Add's line choice: led by the swatch,
 * _20 € de plus_ (`swatch`: 4px before it, as drawn). Not spoken on its
 * own: the row's label says it.
 */
export function OverTag({
  children,
  swatch = false,
}: {
  children: ReactNode;
  swatch?: boolean;
}) {
  return (
    <span
      className={cx(
        "rounded-small bg-surface-container-high pe-1.5 text-amount-small font-semibold num-ink text-over",
        swatch ? "inline-flex items-center gap-1 ps-1" : "ps-1.5",
      )}
      style={{ paddingBlock: OVER_TAG_PADDING_Y }}
    >
      {swatch ? <OverSwatch /> : null}
      {children}
    </span>
  );
}

/**
 * pocket-components § Line progress: the group-accent fill on its track, the
 * plan mark and the overspend past it when over (round 2, item 7: an ink
 * hatch on a segment that bulges to `size.progressOver`, square at the mark
 * and round at its end; the mark `size.planMark` tall with a halo), the
 * rollover marker where the carried amount starts. Decorative: the row's
 * label carries the figures.
 */
export function LineBar({
  spent,
  planned,
  carried,
  color,
  className,
}: {
  spent: Cents;
  planned: Cents;
  carried: Cents;
  color: GroupColor;
  className?: string;
}) {
  const g = barGeometry({ spent, planned, carried });
  return (
    <div
      aria-hidden
      className={cx(
        "relative h-progress-bar rounded-full bg-surface-container-high",
        className,
      )}
    >
      {g.fill > 0 ? (
        <div
          className={cx(
            "absolute inset-y-0 start-0 rounded-full",
            GROUP_COLOR_CLASSES[color].accent,
            MOVES,
          )}
          // A 1 € expense on a 500 € line still shows a dot (min 6px).
          style={{ width: `max(var(--spacing-progress-bar), ${pct(g.fill)})` }}
        />
      ) : null}
      {g.over && g.mark !== null ? (
        <>
          <div
            className={cx(
              "absolute end-0 top-1/2 h-progress-over -translate-y-1/2 bg-over-track",
              g.mark === 0 ? "rounded-full" : "rounded-e-full",
              MOVES,
            )}
            style={{
              ...STRIPES,
              insetInlineStart:
                g.mark === 0 ? 0 : `max(0.5rem, ${pct(g.mark)})`,
            }}
          />
          <div
            className={cx(
              "absolute top-1/2 h-plan-mark w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-on-surface rtl:translate-x-1/2",
              MOVES,
            )}
            // Never closer than 8px to the start when there is a plan.
            style={{
              ...HALO,
              insetInlineStart:
                g.mark === 0 ? "1px" : `max(0.5rem, ${pct(g.mark)})`,
            }}
          />
        </>
      ) : null}
      {g.rollover !== null ? (
        <div
          className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-pencil-line ring-1 ring-surface rtl:translate-x-1/2"
          style={{ insetInlineStart: pct(g.rollover) }}
        />
      ) : null}
    </div>
  );
}
