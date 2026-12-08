"use client";

import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * The check in the 18px box, as Material draws it: from (0.2, 0.5) down to
 * (0.4, 0.7) and up to (0.8, 0.3) of the box, a 2px stroke. Android draws
 * the same path (selection-look `checkMark`).
 */
const CHECK_PATH = "M3.6 9L7.2 12.6L14.4 5.4";

export type CheckboxProps = {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Content at the end of the row (an amount, an edit button). */
  trailing?: ReactNode;
  className?: string;
};

/**
 * A checkbox in a row; the row is the target (pocket-controls § Checkbox).
 * Checked: Encre with a white check, the box filling and the check drawing in
 * with effects-default; reduced motion: the check cross-fades. No base.
 */
export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
  trailing,
  className,
}: CheckboxProps) {
  return (
    <div
      className={cx("flex min-h-list-one-line items-center gap-4", className)}
    >
      <label
        className={cx(
          "state-layer flex flex-1 items-center gap-4 rounded-medium px-4 py-2 text-body-large",
          disabled
            ? "cursor-default text-on-surface/38"
            : "cursor-pointer text-on-surface",
        )}
      >
        <span className="relative inline-flex size-[1.125rem] shrink-0">
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
            className="peer absolute inset-0 size-full cursor-[inherit] appearance-none rounded-[calc(var(--radius-extra-small)/2)] border-2 border-on-surface-variant bg-field transition-colors duration-(--duration-effects-default) ease-(--easing-effects-default) checked:border-primary checked:bg-primary disabled:border-on-surface/38 disabled:checked:bg-on-surface/38"
          />
          <svg
            aria-hidden
            viewBox="0 0 18 18"
            className="check-mark pointer-events-none relative size-full text-on-primary peer-disabled:text-surface"
          >
            <path
              d={CHECK_PATH}
              pathLength={1}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="min-w-0 flex-1">{label}</span>
      </label>
      {trailing}
    </div>
  );
}
