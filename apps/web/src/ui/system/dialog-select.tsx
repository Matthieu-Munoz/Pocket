"use client";

import { useId } from "react";
import { cx } from "./cx";
import { Chevron } from "./disclosure";
import { FieldFrame } from "./field-frame";

/**
 * A select whose choices live in a dialog (settings.md § Web layout: the
 * start day's `[ Le 5 ▾ ]`, whose form has its own sentence and a
 * confirmation): the field anatomy and `expand_more` of `Select`, a button
 * that says it opens a dialog.
 */
export function DialogSelect({
  label,
  value,
  onOpen,
  open,
  id,
  className,
  disabled,
  "aria-label": ariaLabel,
}: {
  label: string;
  /** What is chosen now, as the field shows it. */
  value: string;
  onOpen: () => void;
  /** Whether its dialog is open: the chevron turns with it. */
  open?: boolean;
  id?: string;
  className?: string;
  disabled?: boolean;
  /** The spoken name, when the value needs more words than it shows. */
  "aria-label"?: string;
}) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldFrame
      id={fieldId}
      label={label}
      error={false}
      errorIcon={false}
      disabled={disabled}
      className={className}
    >
      <button
        type="button"
        id={fieldId}
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={onOpen}
        className={cx(
          "min-w-0 flex-1 cursor-pointer self-stretch truncate rounded-[inherit] bg-transparent ps-4 pe-12 text-start text-body-large outline-none disabled:cursor-default",
          disabled ? "text-on-surface/38" : "text-on-surface",
        )}
      >
        {value}
      </button>
      <Chevron
        size={24}
        open={open}
        className={cx(
          "pointer-events-none absolute end-3",
          disabled ? "text-on-surface/38" : "text-on-surface-variant",
        )}
      />
    </FieldFrame>
  );
}
