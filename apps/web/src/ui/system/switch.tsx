"use client";

import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";

export type SwitchProps = {
  label: string;
  /** Helper under the label, e.g. _Enregistré tout seul le jour prévu._ */
  supportingText?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

/**
 * On/off flag in a row; the whole row is the target (pocket-controls
 * § Switch). On: an Encre track, a white 24px thumb with a 16px check. Off:
 * a surfaceContainerHighest track with an outline border and a 16px outline
 * thumb. The thumb slides with spatial-fast; reduced motion: it jumps and
 * only the colours fade (06-motion § Touch reactions).
 */
export function Switch({
  label,
  supportingText,
  checked,
  onChange,
  disabled = false,
  className,
}: SwitchProps) {
  const id = useId();
  return (
    <div
      className={cx(
        "flex min-h-list-one-line items-center gap-4 py-2",
        disabled && "text-on-surface/38",
        className,
      )}
    >
      <label
        htmlFor={id}
        className={cx(
          // Its words wrap; the switch keeps its room (200 % zoom).
          "flex min-w-0 flex-1 flex-col wrap-break-word",
          disabled ? "cursor-default" : "cursor-pointer",
        )}
      >
        <span className="text-body-large">{label}</span>
        {supportingText ? (
          <span
            className={cx(
              "text-body-medium",
              disabled ? "text-on-surface/38" : "text-on-surface-variant",
            )}
          >
            {supportingText}
          </span>
        ) : null}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "group/switch relative inline-flex h-8 w-switch-track-width shrink-0 items-center rounded-full border-2 transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
          // Exclusive color classes: equal-specificity utilities don't
          // override each other by their order in className.
          disabled
            ? "border-on-surface/12 bg-on-surface/12"
            : checked
              ? "border-primary bg-primary"
              : "border-outline bg-surface-container-highest",
        )}
      >
        {/* Inside the 2px border (48 × 28): the thumb's centre sits 14px
            from the off end and 14px from the on end; pressed, it grows to
            28px around the same centre. */}
        <span
          className={cx(
            "switch-thumb relative flex items-center justify-center rounded-full group-[:active:enabled]/switch:size-7",
            checked
              ? "size-6 translate-x-[1.375rem] group-[:active:enabled]/switch:translate-x-5"
              : "size-4 translate-x-1.5 group-[:active:enabled]/switch:translate-x-0",
            disabled
              ? "bg-on-surface/38 text-surface"
              : checked
                ? "bg-on-primary text-primary"
                : "bg-outline",
          )}
        >
          {/* The thumb's 40px state layer: hover 8%, focus and pressed 10%,
              anywhere on the switch (pocket-controls § Switch). */}
          <span
            aria-hidden
            className={cx(
              "pointer-events-none absolute top-1/2 left-1/2 size-button -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 transition-[opacity,background-color] duration-(--duration-effects-fast) ease-(--easing-effects-fast) group-hover/switch:opacity-(--state-layer-hover) group-focus-visible/switch:opacity-(--state-layer-focus) group-active/switch:opacity-(--state-layer-pressed) group-disabled/switch:hidden",
              checked ? "bg-primary" : "bg-on-surface",
            )}
          />
          <Icon
            name="check"
            size={16}
            className={cx(
              "transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
              checked ? "opacity-100" : "opacity-0",
            )}
          />
        </span>
      </button>
    </div>
  );
}
