import { cx } from "./cx";

/** Put on the trigger (positioned): the tooltip shows on its hover and focus. */
export const TOOLTIP_TRIGGER = "group/tooltip";

// Each placement scales in from the corner or edge next to its trigger.
const PLACEMENT = {
  /** Under the trigger, start-aligned (icon buttons). */
  below: "top-full start-0 mt-1 origin-top-left",
  /** After the trigger, vertically centred (the rail's Add button). */
  end: "start-full top-1/2 ms-1 -translate-y-1/2 origin-left",
  /** Over the trigger, end-aligned, clear of the Add button's bar (Add beside the dock). */
  aboveEnd: "bottom-full end-0 mb-4 origin-bottom-right",
  /** Over the trigger, centred (the dock's icon-only tabs). */
  above: "bottom-full start-1/2 mb-1 -translate-x-1/2 origin-bottom",
} as const;

export type TooltipPlacement = keyof typeof PLACEMENT;

/**
 * On a slot at the window's end edge (top app bar actions): its buttons'
 * tooltips open under them end-aligned, so they never spill past the edge
 * (which would also widen a phone's layout viewport).
 */
export const TOOLTIPS_END =
  "[&_.pocket-tooltip]:start-auto [&_.pocket-tooltip]:end-0 [&_.pocket-tooltip]:origin-top-right";

/**
 * The plain tooltip (system-components § Tooltips): `inverseSurface`,
 * `bodySmall`, `corner.extraSmall`, shown on the trigger's hover after
 * 500ms and at once on keyboard focus, fading and scaling in (globals.css
 * `.pocket-tooltip`). By default it repeats the trigger's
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
        "pocket-tooltip pointer-events-none absolute z-(--z-raised) w-max max-w-tooltip-plain-max-width rounded-extra-small bg-inverse-surface px-2 py-1 text-start text-body-small font-normal text-inverse-on-surface shadow-level2",
        PLACEMENT[placement],
      )}
    >
      {label}
    </span>
  );
}
