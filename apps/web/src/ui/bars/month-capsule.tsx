"use client";

import { type MonthKey, pressLook } from "@pocket/shared";
import Link from "next/link";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { pressClasses } from "@/ui/system/press";
import { usePressKey } from "@/ui/system/press-key";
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

/**
 * One month key's classes (round 2 § Item 8): a 44×38 key, corner.medium,
 * on pocket.field with an onSurface chevron, sitting on the keypad's base
 * (`pressLook` variant `key`): pressed, it travels 3px down onto it, and
 * Enter holds it there (`pressed`). Disabled: flat, no base, onSurface 6 %
 * with the chevron at 38 %, and the base's 3px kept below so the row stays
 * 41px. The state layer gives hover 8 % and pressed 10 %; `press` draws the
 * 2px primary focus ring 2px out around the key and its base, and the 48px
 * touch target. Under 600px, once content scrolls under the header
 * (`data-scrolled` on `group/mh`), the bar is surfaceContainer, which is
 * pocket.field in dark, so the face moves one step up to pocket.fieldRaised.
 */
export function monthKeyClasses({
  disabled,
  pressed,
}: {
  disabled: boolean;
  pressed: boolean;
}): string {
  const press = pressClasses(
    pressLook({ variant: "key", pressed, disabled, reducedMotion: false }),
  );
  return cx(
    "state-layer grid w-month-capsule-button-width h-month-capsule-button-height shrink-0 place-items-center rounded-medium",
    TOOLTIP_TRIGGER,
    disabled
      ? "bg-on-surface/6 text-on-surface/38 mb-press-depth"
      : "bg-field text-on-surface max-medium:group-data-scrolled/mh:bg-field-raised",
    press || "touch-target",
  );
}

function MonthKeyTarget({
  month,
  icon,
  label,
  hrefFor,
  onChange,
}: {
  month: MonthKey | null;
  icon: "chevron_left" | "chevron_right";
  label: string;
  hrefFor?: (month: MonthKey) => string;
  onChange?: (month: MonthKey) => void;
}) {
  const keys = usePressKey();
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
        className={monthKeyClasses({ disabled: true, pressed: false })}
      >
        {content}
      </button>
    );
  }
  const className = monthKeyClasses({ disabled: false, pressed: keys.pressed });
  const handlers = {
    onKeyDown: keys.onKeyDown,
    onKeyUp: keys.onKeyUp,
    onBlur: keys.onBlur,
  };
  if (hrefFor) {
    return (
      <Link
        href={hrefFor(month)}
        aria-label={label}
        className={className}
        {...handlers}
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
      className={className}
      {...handlers}
    >
      {content}
    </button>
  );
}

/**
 * The month arrows (round 2 § Item 8, option A): two separate keys 6px
 * apart, _Mois précédent_ (`chevron_left`) and _Mois suivant_
 * (`chevron_right`), each on the keypad's press base. The control is 41px
 * tall with the base. A key with nowhere to go is disabled and flat.
 */
export function MonthCapsule({
  prev,
  next,
  hrefFor,
  onChange,
  className,
}: MonthStep & { className?: string }) {
  return (
    <div className={cx("flex shrink-0 items-start gap-1.5", className)}>
      <MonthKeyTarget
        month={prev}
        icon="chevron_left"
        label="Mois précédent"
        hrefFor={hrefFor}
        onChange={onChange}
      />
      <MonthKeyTarget
        month={next}
        icon="chevron_right"
        label="Mois suivant"
        hrefFor={hrefFor}
        onChange={onChange}
      />
    </div>
  );
}
