"use client";

import type { ReactNode } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";

export type CheckboxProps = {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Content at the end of the row (an amount, an edit button). */
  trailing?: ReactNode;
  className?: string;
};

/** A checkbox in a row; the row is the target. Checked: Encre with a white check (rebrand § Selection controls). No base. */
export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
  trailing,
  className,
}: CheckboxProps) {
  return (
    <div
      className={cx("flex min-h-list-one-line items-center gap-4", className)}
    >
      <label
        className={cx(
          "state-layer flex flex-1 items-center gap-4 rounded-medium px-4 py-2 text-body-large",
          disabled
            ? "cursor-default text-on-surface/38"
            : "cursor-pointer text-on-surface",
        )}
      >
        <span className="relative inline-flex size-[1.125rem] shrink-0">
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
            className="peer absolute inset-0 size-full cursor-[inherit] appearance-none rounded-[calc(var(--radius-extra-small)/2)] border-2 border-on-surface-variant checked:border-primary checked:bg-primary disabled:border-on-surface/38 disabled:checked:bg-on-surface/38"
          />
          <Icon
            name="check"
            size={18}
            weight={500}
            className="pointer-events-none relative hidden text-on-primary peer-checked:inline-block"
          />
        </span>
        <span className="min-w-0 flex-1">{label}</span>
      </label>
      {trailing}
    </div>
  );
}
