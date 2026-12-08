"use client";

import { type IsoDate, VALIDATION_MESSAGES } from "@pocket/shared";
import { type ReactNode, useId, useRef, useState } from "react";
import { cx } from "./cx";
import { FieldFrame } from "./field-frame";
import { IconButton } from "./icon-button";

export type DateFieldProps = {
  label: string;
  value: IsoDate | null;
  /** The last day that can be picked (no future expenses: today). */
  max?: IsoDate;
  onChange: (value: IsoDate) => void;
  errorText?: string | null;
  supportingText?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What the input holds: a day to hand on, a day past `max`, or not a day yet. */
export type DateInput =
  | { kind: "day"; day: IsoDate }
  | { kind: "future"; error: string }
  | { kind: "incomplete" };

/**
 * Reads the input's value. A native `max` only limits the picker: a day typed
 * on the keyboard can land past it, so it is checked here too (ISO days
 * compare as strings) and refused with 09-content's error.
 */
export function readDate(next: string, max: IsoDate | undefined): DateInput {
  if (!ISO_DATE.test(next)) return { kind: "incomplete" };
  if (max !== undefined && next > max)
    return { kind: "future", error: VALIDATION_MESSAGES.futureDate };
  return { kind: "day", day: next as IsoDate };
}

/**
 * A date in the field anatomy (pocket-controls § Text field family): the
 * browser's own date input and picker (native container, themed through
 * `color-scheme`), never a custom calendar, with the `calendar_today` icon
 * button (_Choisir une date_) at the end that opens that picker. A day typed
 * past `max` stays in the field with _La date ne peut pas être dans le
 * futur_ under it and is not handed on (the parent keeps the last valid
 * day); a half-typed day gives way to the last valid one on leaving.
 */
export function DateField({
  label,
  value,
  max,
  onChange,
  errorText,
  supportingText,
  disabled,
  id,
  className,
}: DateFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const input = useRef<HTMLInputElement>(null);
  // What the input shows while it doesn't hold a valid day (typing, or a day past max).
  const [draft, setDraft] = useState<string | null>(null);
  const read = draft === null ? null : readDate(draft, max);
  const ownError = read?.kind === "future" ? read.error : null;
  const shownError = errorText ?? ownError;
  const hasError = Boolean(shownError);
  const below = shownError ?? supportingText;
  return (
    <FieldFrame
      id={fieldId}
      label={label}
      error={hasError}
      disabled={disabled}
      below={below}
      short
      className={className}
    >
      <input
        ref={input}
        id={fieldId}
        type="date"
        value={draft ?? value ?? ""}
        max={max}
        disabled={disabled}
        aria-invalid={hasError || undefined}
        aria-describedby={below ? `${fieldId}-support` : undefined}
        onChange={(event) => {
          const next = readDate(event.target.value, max);
          if (next.kind === "day") {
            setDraft(null);
            onChange(next.day);
          } else {
            setDraft(event.target.value);
          }
        }}
        // A half-typed day gives way to the last valid one; a refused day
        // stays, with its error, until it is corrected.
        onBlur={() => {
          if (read?.kind !== "future") setDraft(null);
        }}
        className={cx(
          "min-w-0 flex-1 self-stretch bg-transparent ps-4 pe-1 text-body-large outline-none [&::-webkit-calendar-picker-indicator]:hidden",
          disabled ? "text-on-surface/38" : "text-on-surface",
          hasError ? "caret-error" : "caret-primary",
        )}
      />
      <IconButton
        icon="calendar_today"
        label="Choisir une date"
        disabled={disabled}
        className="me-1"
        onClick={() => {
          const el = input.current;
          if (!el) return;
          try {
            el.showPicker();
          } catch {
            // No picker to show from here (an older engine, a cross-origin
            // frame): the field itself still takes the date.
            el.focus();
          }
        }}
      />
    </FieldFrame>
  );
}
