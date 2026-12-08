import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";

export type ChipProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  /** A filter chip's state (`aria-pressed`); leave out for an action chip. */
  selected?: boolean;
  /** An icon or avatar before the label (replaced by the check when selected). */
  leading?: ReactNode;
  /** Shows a remove button at the end (input chips: tags). */
  onRemove?: () => void;
  /** The remove button's name; _Retirer « label »_ by default (09-content). */
  removeLabel?: string;
  children: ReactNode;
};

const LOOK =
  "inline-flex h-chip shrink-0 items-center rounded-small border-(length:--spacing-field-border) text-label-large font-medium whitespace-nowrap";

function look(selected: boolean | undefined, disabled: boolean | undefined) {
  if (disabled) return "border-on-surface/12 text-on-surface/38";
  return selected
    ? "border-transparent bg-primary-container text-on-primary-container"
    : "border-outline-variant bg-field text-on-surface-variant";
}

/**
 * Pocket's chip (pocket-controls § Chips): white with a 1.5dp
 * `outlineVariant` border and an `onSurfaceVariant` label, `primaryContainer`
 * with a check when selected, `small` corners. No base: chips toggle, they
 * don't press.
 */
export function Chip({
  selected,
  leading,
  onRemove,
  removeLabel,
  children,
  className,
  disabled,
  type = "button",
  ...rest
}: ChipProps) {
  const lead = selected ? (
    <Icon name="check" size={18} />
  ) : leading ? (
    <span className="inline-flex">{leading}</span>
  ) : null;
  const main = (
    <button
      type={type}
      aria-pressed={selected}
      disabled={disabled}
      className={cx(
        "state-layer inline-flex items-center gap-2 rounded-[inherit]",
        lead ? "ps-2" : "ps-4",
        onRemove
          ? "h-full pe-1"
          : cx("pe-4", LOOK, look(selected, disabled), className),
      )}
      {...rest}
    >
      {lead}
      {children}
    </button>
  );
  if (!onRemove) return main;
  const name =
    removeLabel ??
    (typeof children === "string" ? `Retirer « ${children} »` : undefined);
  return (
    <span className={cx(LOOK, look(selected, disabled), className)}>
      {main}
      <button
        type="button"
        aria-label={name}
        disabled={disabled}
        onClick={onRemove}
        className="state-layer me-1 inline-flex size-6 items-center justify-center rounded-full"
      >
        <Icon name="close" size={18} />
      </button>
    </span>
  );
}
