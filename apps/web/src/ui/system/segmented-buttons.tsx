"use client";

import { useRef } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";
import { nextIndex } from "./segmented-logic";

export type SegmentedOption<V extends string> = {
  value: V;
  label: string;
  icon?: IconName;
};

/**
 * Two or three segments (pocket-controls § Segmented buttons). Four or more
 * options use radio buttons or a select, never a 4-segment row.
 */
export type SegmentedOptions<V extends string> =
  | readonly [SegmentedOption<V>, SegmentedOption<V>]
  | readonly [SegmentedOption<V>, SegmentedOption<V>, SegmentedOption<V>];

export type SegmentedButtonsProps<V extends string> = {
  /** The group's accessible name. */
  label: string;
  options: SegmentedOptions<V>;
  value: V;
  onChange: (value: V) => void;
  className?: string;
};

/**
 * One choice among two or three short options, side by side
 * (pocket-controls § Segmented buttons): a white pill split in segments, the
 * selected one `primaryContainer` with a check. Radio-group semantics: one
 * tab stop, arrow keys move the selection. No base.
 */
export function SegmentedButtons<V extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedButtonsProps<V>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = options.findIndex((o) => o.value === value);
  const tabStop = selected === -1 ? 0 : selected;

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx(
        "inline-flex min-h-button overflow-hidden rounded-full border-(length:--spacing-field-border) border-outline-variant bg-field",
        className,
      )}
    >
      {options.map((option, i) => {
        const checked = i === selected;
        return (
          // biome-ignore lint/a11y/useSemanticElements: an APG radio group of buttons; the tab stop and arrow keys are handled here (nextIndex)
          <button
            key={option.value}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={i === tabStop ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => {
              const next = nextIndex(i, event.key, options.length);
              const target = next === null ? undefined : options[next];
              if (next === null || !target) return;
              event.preventDefault();
              onChange(target.value);
              buttons.current[next]?.focus();
            }}
            className={cx(
              "state-layer focus-inset inline-flex flex-1 items-center justify-center gap-2 px-4 text-label-large font-medium whitespace-nowrap",
              i > 0 &&
                "border-s-(length:--spacing-field-border) border-outline-variant",
              checked
                ? "bg-primary-container text-on-primary-container"
                : "text-on-surface",
            )}
          >
            {checked ? (
              <Icon name="check" size={18} />
            ) : option.icon ? (
              <Icon name={option.icon} size={18} />
            ) : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
