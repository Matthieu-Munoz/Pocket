import type { Cents, GroupColor } from "@pocket/shared";
import type { CSSProperties } from "react";
import { GROUP_COLOR_CLASSES } from "@/ui/plan/group-style";
import { cx } from "@/ui/system/cx";
import { barGeometry } from "./home-view";

/** Lengths move on the standard spring, never past their value (06 § Other changes); reduced motion: instant. */
const MOVES =
  "motion-safe:transition-[width,inset-inline-start] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default";

/** `pocket.over` stripes on `pocket.overTrack`, 45° bottom-left to top-right, 1.5px lines 4px apart. */
const STRIPES: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--color-over) 0 1.5px, transparent 1.5px 5.5px)",
};

const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

/**
 * pocket-components § Line progress: the group-accent fill on its track, the
 * plan mark and the stripes past it when over, the rollover marker where the
 * carried amount starts. Decorative: the row's label carries the figures.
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
              "absolute inset-y-0 end-0 rounded-e-full bg-over-track",
              g.mark === 0 && "rounded-full",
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
              "absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-on-surface rtl:translate-x-1/2",
              MOVES,
            )}
            // Never closer than 8px to the start when there is a plan.
            style={{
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
