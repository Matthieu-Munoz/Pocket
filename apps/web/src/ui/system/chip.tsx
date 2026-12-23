import { NARROW_NBSP } from "@pocket/shared";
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
  /** Full corners instead of `small`: Add's tag chips, among its pills (FZ-07). */
  pill?: boolean;
  children: ReactNode;
};

const LOOK =
  "inline-flex h-chip shrink-0 items-center border-(length:--spacing-field-border) text-label-large font-medium whitespace-nowrap transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast) in-[.pocket-dialog]:h-auto in-[.pocket-dialog]:min-h-chip in-[.pocket-dialog]:max-w-full in-[.pocket-dialog]:whitespace-normal";

const FADE =
  "transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)";

function look(
  selected: boolean | undefined,
  disabled: boolean | undefined,
  pill?: boolean,
) {
  const shape = pill ? "rounded-full" : "rounded-small";
  if (disabled) return cx(shape, "border-on-surface/12 text-on-surface/38");
  return cx(
    shape,
    selected
      ? "border-transparent bg-primary-container text-on-primary-container"
      : "border-outline-variant bg-field text-on-surface-variant",
  );
}

/**
 * Pocket's chip (pocket-controls § Chips): white with a 1.5dp
 * `outlineVariant` border and an `onSurfaceVariant` label, `primaryContainer`
 * with a check when selected, `small` corners. No base: chips toggle, they
 * don't press. The fill fades and the leading content cross-fades to the
 * check on effects-fast; labels ellipsize after 24 characters, but in a
 * dialog, where they wrap (system-components § Dialogs).
 */
export function Chip({
  selected,
  leading,
  onRemove,
  removeLabel,
  pill,
  children,
  className,
  disabled,
  type = "button",
  ...rest
}: ChipProps) {
  // Both stay mounted while a leading icon exists, so the swap cross-fades.
  const lead = leading ? (
    <span className="grid [&>*]:col-start-1 [&>*]:row-start-1">
      <span className={cx("inline-flex", FADE, selected && "opacity-0")}>
        {leading}
      </span>
      <Icon
        name="check"
        size={18}
        filled
        className={cx(
          "self-center justify-self-center",
          FADE,
          !selected && "opacity-0",
        )}
      />
    </span>
  ) : selected === undefined ? null : (
    // Its room opens beside the words; closed, they start at 16px.
    <span
      data-on={selected || undefined}
      className="m-chip-check inline-flex overflow-hidden"
    >
      <Icon name="check" size={18} filled />
    </span>
  );
  const main = (
    <button
      type={type}
      aria-pressed={selected}
      disabled={disabled}
      className={cx(
        "state-layer touch-target inline-flex items-center gap-1 rounded-[inherit]",
        lead ? "ps-2" : "ps-4",
        onRemove
          ? "h-full pe-1"
          : cx("pe-4", LOOK, look(selected, disabled, pill), className),
      )}
      {...rest}
    >
      {lead}
      <span className="max-w-[24ch] truncate in-[.pocket-dialog]:max-w-none in-[.pocket-dialog]:py-1 in-[.pocket-dialog]:text-start in-[.pocket-dialog]:whitespace-normal">
        {children}
      </span>
    </button>
  );
  if (!onRemove) return main;
  const name =
    removeLabel ??
    (typeof children === "string"
      ? `Retirer «${NARROW_NBSP}${children}${NARROW_NBSP}»`
      : undefined);
  return (
    <span className={cx(LOOK, look(selected, disabled, pill), className)}>
      {main}
      <button
        type="button"
        aria-label={name}
        disabled={disabled}
        onClick={onRemove}
        className="state-layer touch-target me-1 inline-flex size-6 items-center justify-center rounded-full"
      >
        <Icon name="close" size={18} />
      </button>
    </span>
  );
}
