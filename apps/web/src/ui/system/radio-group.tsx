"use client";

import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";

export type RadioOption<V extends string> = {
  value: V;
  label: string;
  description?: ReactNode;
  icon?: IconName;
  disabled?: boolean;
};

export type RadioGroupProps<V extends string> = {
  /** The group's visible label (`<legend>`), e.g. _Genre_. */
  legend: string;
  options: readonly RadioOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
  name?: string;
  errorText?: string | null;
  className?: string;
};

/**
 * One choice among listed options; each row is the target (pocket-controls
 * § Radio button). Selected: an Encre ring and a 10px dot that scales in with
 * spatial-fast; reduced motion: the dot cross-fades.
 */
export function RadioGroup<V extends string>({
  legend,
  options,
  value,
  onChange,
  name,
  errorText,
  className,
}: RadioGroupProps<V>) {
  const autoName = useId();
  const groupName = name ?? autoName;
  return (
    <fieldset className={cx("flex flex-col", className)}>
      <legend className="mb-2 text-title-small text-on-surface-variant">
        {legend}
      </legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            "state-layer flex min-h-list-one-line items-center gap-4 rounded-medium px-4 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary has-[:focus-visible]:-outline-offset-2",
            option.disabled
              ? "cursor-default text-on-surface/38"
              : "cursor-pointer text-on-surface",
          )}
        >
          <span className="relative inline-flex size-5 shrink-0">
            <input
              type="radio"
              name={groupName}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="peer absolute inset-0 size-full cursor-[inherit] appearance-none rounded-full border-2 border-on-surface-variant bg-field outline-none transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast) checked:border-primary disabled:border-on-surface/38"
            />
            <span
              aria-hidden
              className="radio-dot pointer-events-none absolute inset-1.25 rounded-full bg-primary peer-disabled:bg-on-surface/38"
            />
          </span>
          {option.icon ? (
            <Icon name={option.icon} className="text-on-surface-variant" />
          ) : null}
          <span className="flex flex-col">
            <span className="text-body-large">{option.label}</span>
            {option.description ? (
              <span className="text-body-medium text-on-surface-variant">
                {option.description}
              </span>
            ) : null}
          </span>
        </label>
      ))}
      {errorText ? (
        <p aria-live="polite" className="px-4 text-body-small text-error">
          {errorText}
        </p>
      ) : null}
    </fieldset>
  );
}
