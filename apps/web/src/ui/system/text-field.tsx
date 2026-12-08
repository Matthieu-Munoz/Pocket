"use client";

import {
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  useId,
} from "react";
import { cx } from "./cx";
import { type FieldDemoState, FieldFrame } from "./field-frame";
import { Icon } from "./icon";

export type TextFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "placeholder" | "size"
> & {
  label: string;
  ref?: Ref<HTMLInputElement>;
  supportingText?: ReactNode;
  /** Error message from 09-content; puts the field in its error state. */
  errorText?: string | null;
  /** `assertive` for the login field (screens/login.md § Accessibility). */
  errorLive?: "polite" | "assertive";
  /** Text after the value, e.g. `€` on amounts (in pencil). */
  suffix?: string;
  /** An icon button at the end (the password visibility toggle). */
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
  errorLive = "polite",
  suffix,
  trailing,
  amount = false,
  hint,
  short = false,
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
    amount === "main" ? "amount-field-main" : amount ? "amount-field" : null;

  return (
    <FieldFrame
      id={fieldId}
      label={label}
      error={hasError}
      disabled={disabled}
      below={below}
      live={errorLive}
      short={short}
      className={className}
      demoState={demoState}
    >
      <input
        id={fieldId}
        // A blank placeholder lets CSS tell empty from filled (:placeholder-shown).
        placeholder={hint ?? " "}
        disabled={disabled}
        aria-invalid={hasError || undefined}
        aria-describedby={below ? `${fieldId}-support` : undefined}
        className={cx(
          "min-w-0 flex-1 self-stretch bg-transparent px-4 py-3 outline-none placeholder:text-transparent focus:placeholder:text-on-surface-variant",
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
            "pe-4",
            amountClass ? cx("num-pencil", amountClass) : "text-body-large",
            disabled ? "text-on-surface/38" : "text-pencil",
          )}
        >
          {suffix}
        </span>
      ) : null}
      {hasError && !trailing ? (
        <Icon name="error" className="me-3 text-error" />
      ) : null}
      {trailing ? <span className="me-1 flex">{trailing}</span> : null}
    </FieldFrame>
  );
}
