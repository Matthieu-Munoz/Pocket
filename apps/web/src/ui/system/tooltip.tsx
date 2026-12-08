import { cx } from "./cx";

/** Put on the trigger (positioned): the tooltip shows on its hover and focus. */
export const TOOLTIP_TRIGGER = "group/tooltip";

const PLACEMENT = {
  /** Under the trigger, start-aligned (icon buttons). */
  below: "top-full start-0 mt-1",
  /** After the trigger, vertically centred (the rail's Add button). */
  end: "start-full top-1/2 ms-1 -translate-y-1/2",
  /** Over the trigger, end-aligned, clear of the Add button's bar (the compact FAB). */
  aboveEnd: "bottom-full end-0 mb-4",
} as const;

export type TooltipPlacement = keyof typeof PLACEMENT;

/**
 * The plain tooltip (system-components § Tooltips): `inverseSurface`,
 * `bodySmall`, `corner.extraSmall`, shown on the trigger's hover after
 * 500ms and at once on keyboard focus. By default it repeats the trigger's
 * accessible name, so it is hidden from screen readers; give it an `id` to
 * make it the trigger's description instead (`aria-describedby`).
 */
export function PlainTooltip({
  label,
  id,
  placement = "below",
}: {
  label: string;
  id?: string;
  placement?: TooltipPlacement;
}) {
  return (
    <span
      data-tooltip=""
      id={id}
      aria-hidden={id ? undefined : true}
      className={cx(
        "pointer-events-none absolute z-20 w-max max-w-tooltip-plain-max-width rounded-extra-small bg-inverse-surface px-2 py-1 text-start text-body-small font-normal text-inverse-on-surface opacity-0 shadow-level2 transition-opacity group-hover/tooltip:opacity-100 group-hover/tooltip:delay-500 group-focus-visible/tooltip:opacity-100",
        PLACEMENT[placement],
      )}
    >
      {label}
    </span>
  );
}
