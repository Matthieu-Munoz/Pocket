import type { GroupColor, InstalmentView } from "@pocket/shared";
import { hatchStyle } from "@/ui/pocket/chart-marks";
import { BarFill } from "@/ui/system/bar-fill";
import { cx } from "@/ui/system/cx";
import { GROUP_COLOR_CLASSES } from "./group-style";

/** Payments to come: the pencil hatch (08-data-viz § Hatches, RW10). */
const PENCIL_HATCH = hatchStyle("pencil");

/**
 * The full Instalment progress (pocket-components § Instalment progress):
 * _Ordinateur : 2 paiements sur 4_, one segment per payment (paid in the
 * group's accent, to come hatched in pencil, the one due this month
 * outlined), _Déjà payé_ in ink, _Reste à payer_ in pencil, then the last
 * month. One spoken sentence; the segments are not stops.
 */
export function InstalmentProgress({
  view,
  color,
  className,
}: {
  view: InstalmentView;
  color: GroupColor;
  className?: string;
}) {
  const accent = GROUP_COLOR_CLASSES[color].accent;
  return (
    // biome-ignore lint/a11y/useSemanticElements: one spoken sentence for a figure, not a form fieldset
    <div
      role="group"
      aria-label={view.spoken}
      className={cx("flex flex-col gap-2", className)}
    >
      <div aria-hidden="true" className="contents">
        <p className="text-body-large text-on-surface">{view.title}</p>
        {view.bar?.kind === "segments" ? (
          <div className="flex h-1.5 gap-0.5">
            {view.bar.segments.map((s) => (
              <span
                key={s.month}
                className={cx(
                  "h-full flex-1 rounded-full",
                  s.state === "paid" ? accent : "bg-surface-container-high",
                  s.due &&
                    "outline-(length:--spacing-stroke-object) outline-offset-1 outline-pencil-line outline-dashed",
                )}
                style={s.state === "paid" ? undefined : PENCIL_HATCH}
              />
            ))}
          </div>
        ) : view.bar?.kind === "continuous" ? (
          <div
            className="h-1.5 overflow-hidden rounded-full bg-surface-container-high"
            style={PENCIL_HATCH}
          >
            <BarFill
              className={cx("block h-full rounded-full", accent)}
              style={{
                width: `${(view.bar.made / Math.max(1, view.bar.count)) * 100}%`,
              }}
            />
          </div>
        ) : null}
        <p className="flex flex-wrap justify-between gap-x-4 text-body-medium">
          <span className="text-on-surface">{view.paid}</span>
          {view.toPay ? (
            <span className="num-pencil text-pencil">{view.toPay}</span>
          ) : null}
        </p>
        <p className="text-body-small text-on-surface-variant">{view.last}</p>
      </div>
    </div>
  );
}
