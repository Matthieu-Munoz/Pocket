"use client";

import { useLayoutEffect, useRef, useState } from "react";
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
  /**
   * One strip across its column, equal parts, no check and no lines between
   * them: in an object's sheet (pocket-objects § Sheet rows).
   */
  plain?: boolean;
  className?: string;
};

/** Whether a row `width` px wide sticks out of what holds it. */
function sticksOut(width: number, holder: HTMLElement): boolean {
  const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(holder);
  const room =
    holder.clientWidth -
    (Number.parseFloat(paddingInlineStart) || 0) -
    (Number.parseFloat(paddingInlineEnd) || 0);
  return width > room;
}

/**
 * One choice among two or three short options, side by side
 * (pocket-controls § Segmented buttons): a white pill split in segments, the
 * selected one `primaryContainer` (in dark `secondaryContainer`, P13) with a
 * check. Radio-group semantics: one tab stop, arrow keys move the
 * selection. No base. Segments are as wide as their content (96px minimum);
 * where they don't fit side by side (a dialog in a 320px window), they close
 * up to their words, then stack;
 * the fill fades with effects-fast and the check enters by widening its
 * segment (spatial-fast); reduced motion: the check cross-fades, no width
 * change (06-motion § Selected segment).
 */
export function SegmentedButtons<V extends string>({
  label,
  options,
  value,
  onChange,
  plain = false,
  className,
}: SegmentedButtonsProps<V>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = options.findIndex((o) => o.value === value);
  const tabStop = selected === -1 ? 0 : selected;

  const group = useRef<HTMLDivElement>(null);
  // The widths of the rows that didn't fit, the full one then the close one:
  // the next layout stands until there is room for an earlier one.
  const [tooWide, setTooWide] = useState<readonly number[]>([]);
  const close = tooWide.length === 1;
  const stacked = tooWide.length === 2;
  useLayoutEffect(() => {
    const row = group.current;
    const holder = row?.parentElement;
    if (!row || !holder) return;
    const place = () => {
      // Nothing to measure in a closed dialog.
      if (row.offsetWidth === 0) return;
      const widths = stacked ? tooWide : [...tooWide, row.offsetWidth];
      const fits = widths.findIndex((width) => !sticksOut(width, holder));
      const next = fits === -1 ? widths : widths.slice(0, fits);
      if (next.length !== tooWide.length) setTooWide(next);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(holder);
    return () => observer.disconnect();
  }, [tooWide, stacked]);

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      className={cx(
        // No overflow clip: it would cut each segment's 48px touch target.
        plain
          ? "grid auto-cols-fr grid-flow-col ring-(length:--spacing-stroke-object) ring-outline-variant ring-inset"
          : "inline-flex min-h-button border-(length:--spacing-field-border) border-outline-variant bg-field",
        // Stacked in a column that scrolls (Add), it keeps its height.
        stacked ? "shrink-0 flex-col rounded-large" : "rounded-full",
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
              "state-layer touch-target focus-inset inline-flex items-center justify-center",
              plain
                ? "min-h-11 px-2 py-1 text-center text-object-label"
                : "text-label-large font-medium whitespace-nowrap",
              plain && (checked ? "font-semibold" : "font-medium"),
              "transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
              !plain && (close ? "min-w-touch-target px-2" : "min-w-24 px-4"),
              stacked && "min-h-touch-target",
              i === 0 && (stacked ? "rounded-t-large" : "rounded-s-full"),
              i === options.length - 1 &&
                (stacked ? "rounded-b-large" : "rounded-e-full"),
              !plain && i > 0 && "border-outline-variant",
              !plain &&
                i > 0 &&
                (stacked
                  ? "border-t-(length:--spacing-field-border)"
                  : "border-s-(length:--spacing-field-border)"),
              // R18: an inset ring on the selected fill takes its content colour.
              checked
                ? "bg-primary-container text-on-primary-container focus-visible:outline-on-primary-container"
                : "text-on-surface",
              // P13: dark's primaryContainer is a saturated brand blue, the
              // loudest thing on Plan; dark draws the selection tonal, as
              // Android does (selection-look). High contrast keeps it.
              checked &&
                !plain &&
                "dark:not-contrast-more:bg-secondary-container dark:not-contrast-more:text-on-secondary-container dark:not-contrast-more:focus-visible:outline-on-secondary-container",
            )}
          >
            {plain ? null : option.icon ? (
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
                      "me-2 transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast) motion-safe:transition-[opacity,scale,rotate] motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-(--easing-spatial-fast)",
                      !checked &&
                        "opacity-0 motion-safe:scale-75 motion-safe:-rotate-12",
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
