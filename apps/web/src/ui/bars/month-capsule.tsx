import type { MonthKey } from "@pocket/shared";
import Link from "next/link";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { PlainTooltip, TOOLTIP_TRIGGER } from "@/ui/system/tooltip";

export type MonthStep = {
  /** The previous month, or null at the start of the range (disabled). */
  prev: MonthKey | null;
  /** The next month, or null at the end of the range (disabled). */
  next: MonthKey | null;
  /** Links: the URL of another month. */
  hrefFor?: (month: MonthKey) => string;
  /** Buttons. */
  onChange?: (month: MonthKey) => void;
};

const TARGET =
  "state-layer touch-target relative grid w-month-capsule-button-width h-month-capsule-button-height place-items-center rounded-full text-on-surface";

/**
 * The month capsule (bars spec § Month capsule): a 40px pill on
 * pocket.object with a 1px outlineVariant border, holding `chevron_left`
 * (_Mois précédent_) and `chevron_right` (_Mois suivant_), each a 44×38
 * target extended to 48 by the hit slop, around a 1×20 divider. A chevron
 * with nowhere to go is disabled at 38 %.
 */
export function MonthCapsule({
  prev,
  next,
  hrefFor,
  onChange,
  className,
}: MonthStep & { className?: string }) {
  const target = (
    month: MonthKey | null,
    icon: "chevron_left" | "chevron_right",
    label: string,
  ) => {
    const content = (
      <>
        <Icon name={icon} />
        <PlainTooltip label={label} />
      </>
    );
    if (month === null) {
      return (
        <button
          type="button"
          disabled
          aria-label={label}
          className={cx(TARGET, TOOLTIP_TRIGGER, "text-on-surface/38")}
        >
          {content}
        </button>
      );
    }
    if (hrefFor) {
      return (
        <Link
          href={hrefFor(month)}
          aria-label={label}
          className={cx(TARGET, TOOLTIP_TRIGGER)}
        >
          {content}
        </Link>
      );
    }
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => onChange?.(month)}
        className={cx(TARGET, TOOLTIP_TRIGGER)}
      >
        {content}
      </button>
    );
  };
  return (
    <div
      className={cx(
        "flex h-month-capsule shrink-0 items-center rounded-full border border-outline-variant bg-object",
        className,
      )}
    >
      {target(prev, "chevron_left", "Mois précédent")}
      <span aria-hidden className="h-5 w-px bg-outline-variant" />
      {target(next, "chevron_right", "Mois suivant")}
    </div>
  );
}
