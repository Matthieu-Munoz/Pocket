"use client";

import type { IsoDate } from "@pocket/shared";
import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { FieldFrame } from "./field-frame";

export type DateFieldProps = {
  label: string;
  value: IsoDate | null;
  /** The last day that can be picked (no future expenses: today). */
  max?: IsoDate;
  onChange: (value: IsoDate) => void;
  errorText?: string | null;
  supportingText?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The day the field hands to its parent, or null to keep the last valid one.
 * A native `max` only limits the picker: a day typed on the keyboard can land
 * past it, so it is checked here too (ISO days compare as strings).
 */
export function acceptDate(
  next: string,
  max: IsoDate | undefined,
): IsoDate | null {
  if (!ISO_DATE.test(next)) return null;
  if (max !== undefined && next > max) return null;
  return next as IsoDate;
}

/**
 * A date in the field anatomy: the browser's own date input and picker
 * (native container, themed through `color-scheme`), never a custom calendar.
 */
export function DateField({
  label,
  value,
  max,
  onChange,
  errorText,
  supportingText,
  disabled,
  id,
  className,
}: DateFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hasError = Boolean(errorText);
  const below = errorText ?? supportingText;
  return (
    <FieldFrame
      id={fieldId}
      label={label}
      error={hasError}
      disabled={disabled}
      below={below}
      short
      className={className}
    >
      <input
        id={fieldId}
        type="date"
        value={value ?? ""}
        max={max}
        disabled={disabled}
        aria-invalid={hasError || undefined}
        aria-describedby={below ? `${fieldId}-support` : undefined}
        onChange={(event) => {
          // Cleared, half-typed or past-max dates keep the last valid value.
          const next = acceptDate(event.target.value, max);
          if (next !== null) onChange(next);
        }}
        className={cx(
          "min-w-0 flex-1 self-stretch bg-transparent px-4 text-body-large outline-none",
          disabled ? "text-on-surface/38" : "text-on-surface",
          hasError ? "caret-error" : "caret-primary",
        )}
      />
    </FieldFrame>
  );
}
