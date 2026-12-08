"use client";

import { type ReactNode, type SelectHTMLAttributes, useId } from "react";
import { cx } from "./cx";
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
 * `<select>` styled as the filled field, so touch devices keep their picker
 * (system-components § Menus and selects).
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
  const supportId = `${fieldId}-support`;
  const hasError = Boolean(errorText);
  const below = errorText ?? supportingText;
  return (
    <div className={cx("flex w-full max-w-[68ch] flex-col gap-1", className)}>
      <div
        className={cx(
          "relative flex h-text-field items-center rounded-t-extra-small",
          "before:pointer-events-none before:absolute before:inset-0 before:rounded-t-[inherit] before:bg-on-surface before:opacity-0",
          // Exclusive color classes: equal-specificity utilities don't
          // override each other by their order in className.
          disabled
            ? "bg-on-surface/4"
            : "bg-surface-container-high hover:before:opacity-(--state-layer-hover)",
        )}
      >
        <select
          id={fieldId}
          disabled={disabled}
          aria-invalid={hasError || undefined}
          aria-describedby={below ? supportId : undefined}
          className={cx(
            "peer relative h-full w-full appearance-none bg-transparent ps-4 pe-12 pt-6 pb-2 text-body-large outline-none",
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
        <label
          htmlFor={fieldId}
          className={cx(
            "pointer-events-none absolute start-4 top-2 text-body-small",
            disabled
              ? "text-on-surface/38"
              : hasError
                ? "text-error"
                : "text-on-surface-variant peer-focus:text-primary",
          )}
        >
          {label}
        </label>
        <Icon
          name="expand_more"
          className="pointer-events-none absolute end-3 text-on-surface-variant"
        />
        <span
          aria-hidden
          className={cx(
            "pointer-events-none absolute inset-x-0 bottom-0",
            hasError
              ? "h-0.5 bg-error"
              : "h-px bg-on-surface-variant peer-focus:h-0.5 peer-focus:bg-primary",
          )}
        />
      </div>
      <p
        id={supportId}
        aria-live="polite"
        className={cx(
          "min-h-4 px-4 text-body-small",
          hasError ? "text-error" : "text-on-surface-variant",
        )}
      >
        {below}
      </p>
    </div>
  );
}
