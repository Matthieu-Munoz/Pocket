import { cx } from "@/ui/system/cx";

/**
 * Where the owner is in _Premiers pas_ (pocket-components § Setup progress):
 * the label above equal segments; done ones in ink, the current one on the
 * highlighter, skipped ones (_Passer_) a well with a dashed pencil outline
 * (they can still be done later), the rest to come. Not a focus stop: the
 * step title carries it.
 */
export function SetupProgress({
  current,
  total,
  skipped = [],
  className,
}: {
  /** 1-based. */
  current: number;
  total: number;
  /** 1-based steps passed with _Passer_. */
  skipped?: readonly number[];
  className?: string;
}) {
  return (
    <div aria-hidden className={cx("flex flex-col gap-2", className)}>
      <p className="text-label-medium text-on-surface-variant">
        Étape {current} sur {total}
      </p>
      <div className="flex gap-1">
        {Array.from({ length: total }, (_, i) => {
          const step = i + 1;
          if (step !== current && skipped.includes(step)) {
            return <SkippedSegment key={step} />;
          }
          return (
            <span
              key={step}
              className={cx(
                "h-1.5 flex-1 rounded-full transition-colors duration-(--duration-effects-default) ease-effects-default",
                step === current
                  ? "bg-highlight"
                  : step < current
                    ? "bg-primary"
                    : "bg-surface-container-high",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

/**
 * A skipped step: the well with the planned outline, pencil line 1.5px in
 * dash 4, gap 3 (05-shape-elevation § Planned outline), which a CSS dashed
 * border can't draw.
 */
function SkippedSegment() {
  return (
    <svg
      aria-hidden
      data-skipped
      className="h-1.5 flex-1 overflow-visible"
      preserveAspectRatio="none"
    >
      <rect
        x="0.75"
        y="0.75"
        rx="2.25"
        style={{
          width: "calc(100% - var(--spacing-stroke-object))",
          height: "calc(100% - var(--spacing-stroke-object))",
        }}
        className="fill-surface-container-high stroke-pencil-line"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
    </svg>
  );
}
