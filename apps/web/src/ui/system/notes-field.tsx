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
  /** Hint shown only while empty and focused (_Ajouter une description_). */
  hint?: string;
  disabled?: boolean;
  /** While the form saves: read-only, still legible (patterns § Saving states). */
  readOnly?: boolean;
  className?: string;
};

/** Multi-line notes in the field anatomy; the box grows with the text to 4 lines, then scrolls. */
export function NotesField({
  label,
  value,
  onChange,
  maxLength,
  supportingText,
  hint,
  disabled,
  readOnly,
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
        placeholder={hint}
        disabled={disabled}
        readOnly={readOnly}
        aria-describedby={supportingText ? `${id}-support` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cx(
          "field-sizing-content min-h-24 max-h-[calc(4lh+1.5rem)] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-4 py-3 text-body-large caret-primary outline-none placeholder:text-transparent focus:placeholder:text-on-surface-variant",
          disabled ? "text-on-surface/38" : "text-on-surface",
        )}
      />
    </FieldFrame>
  );
}
