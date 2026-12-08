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

/** On/off flag in a row; the whole row is the target. On: an Encre track with a white thumb (rebrand § Selection controls). */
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
          "flex flex-1 flex-col",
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
          "group/switch relative inline-flex h-8 w-switch-track-width shrink-0 items-center rounded-full border-2 transition-colors",
          // Exclusive color classes: equal-specificity utilities don't
          // override each other by their order in className.
          disabled
            ? "border-on-surface/12 bg-on-surface/12"
            : checked
              ? "border-primary bg-primary"
              : "border-outline bg-field",
        )}
      >
        <span
          className={cx(
            "flex items-center justify-center rounded-full transition-all group-active/switch:size-7",
            checked ? "ms-[1.375rem] size-6" : "ms-1.5 size-4",
            disabled
              ? checked
                ? "bg-surface text-on-surface/38"
                : "bg-on-surface/38"
              : checked
                ? "bg-on-primary text-primary"
                : "bg-outline",
          )}
        >
          {checked ? <Icon name="check" size={18} /> : null}
        </span>
      </button>
    </div>
  );
}
