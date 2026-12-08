"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  useId,
} from "react";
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
  /**
   * While the form saves: the value stays legible and can't change (a
   * native select has no readonly, so it is `aria-readonly` and ignores
   * input; patterns § Saving states).
   */
  readOnly?: boolean;
  className?: string;
};

/**
 * A plain option list in a form (_Fréquence_, start day, group): the native
 * `<select>` in the field anatomy, so touch devices keep their picker
 * (rebrand § Text fields; system-components § Menus and selects). Where the
 * browser supports `appearance: base-select`, its list takes the menu tokens
 * (globals.css `.pocket-select`); `expand_more` turns 180° while it is open.
 */
export function Select({
  label,
  options,
  supportingText,
  errorText,
  className,
  id,
  disabled,
  readOnly,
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
      errorIcon={false}
      disabled={disabled}
      below={below}
      className={className}
    >
      <select
        id={fieldId}
        disabled={disabled}
        aria-invalid={hasError || undefined}
        aria-readonly={readOnly || undefined}
        aria-describedby={below ? `${fieldId}-support` : undefined}
        className={cx(
          readOnly && "pointer-events-none",
          "pocket-select min-w-0 flex-1 cursor-pointer appearance-none self-stretch rounded-[inherit] bg-transparent ps-4 text-body-large outline-none disabled:cursor-default",
          hasError ? "pe-20" : "pe-12",
          disabled ? "text-on-surface/38" : "text-on-surface",
        )}
        {...select}
        {...(readOnly
          ? {
              // Controlled: ignoring the change keeps the value.
              onChange: () => {},
              onKeyDown: (event: KeyboardEvent<HTMLSelectElement>) => {
                if (event.key !== "Tab") event.preventDefault();
              },
            }
          : null)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      {hasError ? (
        <Icon
          name="error"
          className="pointer-events-none absolute end-12 text-error"
        />
      ) : null}
      <Icon
        name="expand_more"
        className={cx(
          "pocket-select-icon pointer-events-none absolute end-3",
          disabled ? "text-on-surface/38" : "text-on-surface-variant",
        )}
      />
    </FieldFrame>
  );
}
