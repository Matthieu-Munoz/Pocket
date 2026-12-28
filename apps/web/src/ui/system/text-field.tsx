"use client";

import {
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  useId,
} from "react";
import { cx } from "./cx";
import { type FieldDemoState, FieldFrame } from "./field-frame";

export type TextFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "placeholder" | "size"
> & {
  label: string;
  ref?: Ref<HTMLInputElement>;
  supportingText?: ReactNode;
  /** Error message from 09-content; puts the field in its error state. */
  errorText?: string | null;
  /** The error leaves at once, not over its exit: it quotes a secret. */
  errorAtOnce?: boolean;
  /** Text after the value, e.g. `€` on amounts (pencil colour, upright). */
  suffix?: string;
  /** The hint shows in the empty field without focus too (a line's plan, _sur 155_ €). */
  hintAtRest?: boolean;
  /** An icon button at the end (e.g. _Effacer_). */
  trailing?: ReactNode;
  /**
   * Right-aligned amount in the amount style: `titleLarge` size, or
   * `headlineSmall` for the main amount of a form (`"main"`).
   */
  amount?: boolean | "main";
  /** Hint shown only while empty and focused; never instead of the label. */
  hint?: string;
  /** Short fields (amount, day) stop at 360px on web. */
  short?: boolean;
  /** The 40px field with its label inline, on mouse-first web only (`FieldFrame`). */
  dense?: boolean;
  /** The amount at the end of a row that shows its name (`FieldFrame`). */
  inRow?: boolean;
  /** Class on the outer wrapper. */
  className?: string;
  /** Holds the field focused or hovered: the /kit gallery only. */
  demoState?: FieldDemoState;
};

/** Pocket's text field: label above, white box, focus halo (rebrand § Text fields). */
export function TextField({
  label,
  supportingText,
  errorText,
  errorAtOnce,
  suffix,
  hintAtRest = false,
  trailing,
  amount = false,
  hint,
  short = false,
  dense = false,
  inRow = false,
  className,
  id,
  disabled,
  demoState,
  ...input
}: TextFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hasError = Boolean(errorText);
  const below = errorText ?? supportingText;
  const amountClass =
    amount === "main"
      ? "amount-field-main"
      : inRow
        ? "text-amount-account"
        : amount
          ? "amount-field"
          : null;

  return (
    <FieldFrame
      id={fieldId}
      label={label}
      error={hasError}
      disabled={disabled}
      below={below}
      belowAtOnce={errorAtOnce}
      short={short}
      dense={dense}
      inRow={inRow}
      className={className}
      demoState={demoState}
      trailing={trailing}
    >
      <input
        id={fieldId}
        // A blank placeholder lets CSS tell empty from filled (:placeholder-shown).
        placeholder={hint ?? " "}
        disabled={disabled}
        aria-invalid={hasError || undefined}
        aria-describedby={below ? `${fieldId}-support` : undefined}
        className={cx(
          "min-w-0 flex-1 self-stretch bg-transparent outline-none",
          inRow ? "px-3" : "px-4 max-narrow:px-2.5 py-3",
          dense && "pointer-fine:py-2",
          hintAtRest
            ? "placeholder:text-on-surface-variant"
            : "placeholder:text-transparent focus:placeholder:text-on-surface-variant",
          amountClass ? cx("text-end num-ink", amountClass) : "text-body-large",
          suffix && "pe-1",
          disabled ? "text-on-surface/38" : "text-on-surface",
          hasError ? "caret-error" : "caret-primary",
        )}
        {...input}
      />
      {suffix ? (
        <span
          aria-hidden
          className={cx(
            inRow ? "pe-3" : "pe-4",
            amountClass
              ? cx("num-ink", inRow ? "text-amount-body" : amountClass)
              : "text-body-large",
            disabled ? "text-on-surface/38" : "text-pencil",
          )}
        >
          {suffix}
        </span>
      ) : null}
    </FieldFrame>
  );
}
