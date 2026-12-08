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
          return (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed segments
              key={i}
              className={cx(
                "h-1.5 flex-1 rounded-full transition-colors",
                step === current
                  ? "bg-highlight"
                  : skipped.includes(step)
                    ? "border-[1.5px] border-dashed border-pencil-line bg-surface-container-high"
                    : step < current
                      ? "bg-ink"
                      : "bg-surface-container-high",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}
