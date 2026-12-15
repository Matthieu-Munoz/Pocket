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
 * selected one `primaryContainer` (in dark `secondaryContainer`, P13) with a
 * check. Radio-group semantics: one tab stop, arrow keys move the
 * selection. No base. Segments are as wide as their content (96px minimum);
 * the fill fades with effects-fast and the check enters by widening its
 * segment (spatial-fast); reduced motion: the check cross-fades, no width
 * change (06-motion § Selected segment).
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
        // No overflow clip: it would cut each segment's 48px touch target.
        "inline-flex min-h-button rounded-full border-(length:--spacing-field-border) border-outline-variant bg-field",
        // A phone at 200 % text (195px): three segments don't fit side by
        // side, they stack.
        "max-[18rem]:flex-col max-[18rem]:rounded-large",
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
              "state-layer touch-target focus-inset inline-flex min-w-24 max-[18rem]:min-h-touch-target items-center justify-center px-4 text-label-large font-medium whitespace-nowrap",
              "transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
              i === 0 &&
                "rounded-s-full max-[18rem]:rounded-none max-[18rem]:rounded-t-large",
              i === options.length - 1 &&
                "rounded-e-full max-[18rem]:rounded-none max-[18rem]:rounded-b-large",
              i > 0 &&
                "border-s-(length:--spacing-field-border) border-outline-variant max-[18rem]:border-s-0 max-[18rem]:border-t-(length:--spacing-field-border)",
              // R18: an inset ring on the selected fill takes its content colour.
              checked
                ? "bg-primary-container text-on-primary-container focus-visible:outline-on-primary-container"
                : "text-on-surface",
              // P13: dark's primaryContainer is a saturated brand blue, the
              // loudest thing on Plan; dark draws the selection tonal, as
              // Android does (selection-look). High contrast keeps it.
              checked &&
                "dark:not-contrast-more:bg-secondary-container dark:not-contrast-more:text-on-secondary-container dark:not-contrast-more:focus-visible:outline-on-secondary-container",
            )}
          >
            {option.icon ? (
              // An icon segment keeps its width: the icon cross-fades to the check.
              <span className="me-2 grid size-[1.125rem] [&>*]:col-start-1 [&>*]:row-start-1">
                <Icon
                  name={option.icon}
                  size={18}
                  className={cx(
                    "transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
                    checked && "opacity-0",
                  )}
                />
                <Icon
                  name="check"
                  size={18}
                  filled
                  className={cx(
                    "transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
                    !checked && "opacity-0",
                  )}
                />
              </span>
            ) : (
              <span
                aria-hidden
                data-check
                className={cx(
                  "grid motion-safe:transition-[grid-template-columns] motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-(--easing-spatial-fast)",
                  checked ? "grid-cols-[1fr]" : "grid-cols-[0fr]",
                )}
              >
                <span className="overflow-hidden">
                  <Icon
                    name="check"
                    size={18}
                    filled
                    className={cx(
                      "me-2 transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
                      !checked && "opacity-0",
                    )}
                  />
                </span>
              </span>
            )}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
