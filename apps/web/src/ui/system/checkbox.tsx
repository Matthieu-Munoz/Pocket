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
  /** Error: `error` border, and fill when checked (its message sits with the form). */
  error?: boolean;
  /** Content at the end of the row (an amount, an edit button). */
  trailing?: ReactNode;
  className?: string;
};

/**
 * A checkbox in a row; the row is the target (pocket-controls § Checkbox).
 * Checked: Encre with a white check, the box filling and the check drawing in
 * with effects-default; reduced motion: the check cross-fades. No base.
 * Hover, focus and press show a circular 40px state layer around the box,
 * and keyboard focus a circular ring.
 */
export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
  error = false,
  trailing,
  className,
}: CheckboxProps) {
  return (
    <div
      className={cx(
        // A phone at 200 %: what trails goes under a label it would push out.
        "flex min-h-list-one-line items-center gap-4 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0",
        className,
      )}
    >
      <label
        className={cx(
          "group/checkbox flex flex-1 max-[18.75rem]:flex-auto items-center gap-4 px-4 py-2 text-body-large",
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
            aria-invalid={error || undefined}
            onChange={(event) => onChange(event.target.checked)}
            className={cx(
              "peer absolute inset-0 size-full cursor-[inherit] appearance-none rounded-[calc(var(--radius-extra-small)/2)] border-2 bg-field outline-none transition-colors duration-(--duration-effects-default) ease-(--easing-effects-default) disabled:border-on-surface/38 disabled:checked:bg-on-surface/38",
              error
                ? "border-error checked:bg-error"
                : "border-on-surface-variant checked:border-primary checked:bg-primary",
            )}
          />
          <span
            aria-hidden
            data-state-layer
            className={cx(
              "pointer-events-none absolute top-1/2 left-1/2 size-button -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast) peer-disabled:hidden",
              "group-hover/checkbox:opacity-(--state-layer-hover) group-active/checkbox:opacity-(--state-layer-pressed) peer-focus-visible:opacity-(--state-layer-focus)",
              "peer-focus-visible:outline-2 peer-focus-visible:outline-primary",
              error ? "bg-error" : "bg-on-surface",
            )}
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
