"use client";

import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";

export type TextFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "placeholder" | "size"
> & {
  label: string;
  supportingText?: ReactNode;
  /** Error message from 09-content; puts the field in its error state. */
  errorText?: string | null;
  /** `assertive` for the login field (screens/login.md § Accessibility). */
  errorLive?: "polite" | "assertive";
  /** Text after the value, e.g. `€` on amounts. */
  suffix?: string;
  /** An icon button at the end (the password visibility toggle). */
  trailing?: ReactNode;
  /** Right-aligned tabular value (amounts). */
  amount?: boolean;
  /** Hint shown only while empty and focused; never instead of the label. */
  hint?: string;
  /** Short fields (amount, day) stop at 360px on web. */
  short?: boolean;
  /** Class on the outer wrapper. */
  className?: string;
};

/** M3 filled text field (system-components § Text fields). */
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
  ...input
}: TextFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const supportId = `${fieldId}-support`;
  const hasError = Boolean(errorText);
  const below = errorText ?? supportingText;

  return (
    <div
      className={cx(
        "flex w-full flex-col gap-1",
        short ? "max-w-90" : "max-w-[68ch]",
        className,
      )}
    >
      <div
        className={cx(
          "relative flex h-text-field items-center rounded-t-extra-small bg-surface-container-high",
          "before:pointer-events-none before:absolute before:inset-0 before:rounded-t-[inherit] before:bg-on-surface before:opacity-0 hover:before:opacity-(--state-layer-hover)",
          disabled &&
            "bg-on-surface/4 text-on-surface/38 hover:before:opacity-0",
        )}
      >
        <input
          id={fieldId}
          // A blank placeholder lets CSS tell empty from filled (:placeholder-shown).
          placeholder={hint ?? " "}
          disabled={disabled}
          aria-invalid={hasError || undefined}
          aria-describedby={below ? supportId : undefined}
          className={cx(
            "peer relative h-full min-w-0 flex-1 bg-transparent ps-4 pe-4 pt-6 pb-2 text-on-surface caret-primary outline-none placeholder:text-transparent focus:placeholder:text-on-surface-variant",
            amount ? "text-end text-amount-body num-ink" : "text-body-large",
            hasError && "caret-error",
            disabled && "text-on-surface/38",
          )}
          {...input}
        />
        <label
          htmlFor={fieldId}
          className={cx(
            "pointer-events-none absolute start-4 top-4 origin-top-left truncate text-body-large text-on-surface-variant transition-all",
            "peer-focus:top-2 peer-focus:text-body-small peer-focus:text-primary",
            "peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:text-body-small",
            hasError && "text-error peer-focus:text-error",
            disabled && "text-on-surface/38",
          )}
        >
          {label}
        </label>
        {suffix ? (
          <span
            aria-hidden
            className="relative pe-4 pt-4 text-body-large text-on-surface-variant"
          >
            {suffix}
          </span>
        ) : null}
        {hasError && !trailing ? (
          <Icon name="error" className="relative me-3 text-error" />
        ) : null}
        {trailing ? <span className="relative me-1">{trailing}</span> : null}
        <span
          aria-hidden
          className={cx(
            "pointer-events-none absolute inset-x-0 bottom-0 h-px bg-on-surface-variant",
            "peer-focus:h-0.5 peer-focus:bg-primary",
            hasError && "h-0.5 bg-error peer-focus:bg-error",
          )}
        />
      </div>
      <p
        id={supportId}
        aria-live={errorLive}
        className={cx(
          "min-h-4 px-4 text-body-small",
          hasError ? "text-error" : "text-on-surface-variant",
        )}
      >
        {below}
      </p>
    </div>
  );
}
