"use client";

import { type ReactNode, type SelectHTMLAttributes, useId } from "react";
import { cx } from "./cx";
import { FieldFrame } from "./field-frame";
import { Icon } from "./icon";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "children"
> & {
  label: string;
  options: readonly SelectOption[];
  supportingText?: ReactNode;
  errorText?: string | null;
  className?: string;
};

/**
 * A plain option list in a form (_Fréquence_, start day, group): the native
 * `<select>` in the field anatomy, so touch devices keep their picker
 * (rebrand § Text fields; system-components § Menus and selects).
 */
export function Select({
  label,
  options,
  supportingText,
  errorText,
  className,
  id,
  disabled,
  ...select
}: SelectProps) {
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
      className={className}
    >
      <select
        id={fieldId}
        disabled={disabled}
        aria-invalid={hasError || undefined}
        aria-describedby={below ? `${fieldId}-support` : undefined}
        className={cx(
          "min-w-0 flex-1 cursor-pointer appearance-none self-stretch rounded-[inherit] bg-transparent ps-4 pe-12 text-body-large outline-none disabled:cursor-default",
          disabled ? "text-on-surface/38" : "text-on-surface",
        )}
        {...select}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon
        name="expand_more"
        className={cx(
          "pointer-events-none absolute end-3",
          disabled ? "text-on-surface/38" : "text-on-surface-variant",
        )}
      />
    </FieldFrame>
  );
}
