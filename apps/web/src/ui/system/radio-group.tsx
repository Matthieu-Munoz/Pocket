"use client";

import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";
import { Reveal } from "./reveal";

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
  const errorId = `${autoName}-error`;
  const hasError = Boolean(errorText);
  return (
    <fieldset
      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a fieldset of radios is a radiogroup; the role carries aria-invalid (10-accessibility § Forms)
      role="radiogroup"
      aria-invalid={hasError || undefined}
      aria-describedby={hasError ? errorId : undefined}
      className={cx("flex flex-col", className)}
    >
      <legend className="mb-2 text-title-small text-on-surface-variant">
        {legend}
      </legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            "state-layer flex min-h-list-one-line items-center gap-4 rounded-medium px-4 py-2 max-narrow:gap-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary has-[:focus-visible]:-outline-offset-2",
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
          <span className="flex min-w-0 flex-col">
            <span className="text-body-large">{option.label}</span>
            {option.description ? (
              // A figure in it wraps too on a phone at 200 % zoom.
              <span className="text-body-medium text-on-surface-variant max-narrow:**:whitespace-normal">
                {option.description}
              </span>
            ) : null}
          </span>
        </label>
      ))}
      {/* Always mounted, so the first error is announced (10-accessibility § Forms). */}
      <p
        id={errorId}
        aria-live="polite"
        className="px-4 text-body-small text-error"
      >
        <Reveal as="span" show={hasError}>
          <span className="flex items-center gap-1">
            <Icon name="error" size={16} />
            {errorText}
          </span>
        </Reveal>
      </p>
    </fieldset>
  );
}
