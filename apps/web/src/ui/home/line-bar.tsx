import {
  type Cents,
  type GroupColor,
  OVER_HATCH,
  OVER_SWATCH_CORNER,
  PLAN_MARK,
} from "@pocket/shared";
import type { CSSProperties } from "react";
import { GROUP_COLOR_CLASSES } from "@/ui/plan/group-style";
import { cx } from "@/ui/system/cx";
import { barGeometry } from "./home-view";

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
