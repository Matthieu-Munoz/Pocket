"use client";

import { useId } from "react";
import { cx } from "./cx";
import { FieldFrame } from "./field-frame";

export type NotesFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  supportingText?: string;
  disabled?: boolean;
  className?: string;
};

/** Multi-line notes in the field anatomy; the box grows with the text. */
export function NotesField({
  label,
  value,
  onChange,
  maxLength,
  supportingText,
  disabled,
  className,
}: NotesFieldProps) {
  const id = useId();
  return (
    <FieldFrame
      id={id}
      label={label}
      error={false}
      disabled={disabled}
      below={supportingText}
      multiline
      className={className}
      belowEnd={
        maxLength === undefined ? null : (
          <span aria-hidden className="tabular text-on-surface-variant">
            {`${value.length} / ${maxLength}`}
          </span>
        )
      }
    >
      <textarea
        id={id}
        value={value}
        maxLength={maxLength}
        rows={3}
        disabled={disabled}
        aria-describedby={supportingText ? `${id}-support` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cx(
          "field-sizing-content min-h-24 min-w-0 flex-1 resize-none bg-transparent px-4 py-3 text-body-large caret-primary outline-none",
          disabled ? "text-on-surface/38" : "text-on-surface",
        )}
      />
    </FieldFrame>
  );
}
