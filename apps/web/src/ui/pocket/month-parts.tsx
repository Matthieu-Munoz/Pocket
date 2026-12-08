// Parts the month switcher and the month list share (pocket-components §
// Month switcher). No "use client": Server Components render them too.
import { cx } from "@/ui/system/cx";

/** The current month marked with the highlighter, a text-box fill (02-color; D21). */
export const HIGHLIGHTED =
  "-mx-1 rounded-extra-small bg-highlight px-1 text-on-highlight";

/**
 * The 8px status dot: outline `pocket.pencilLine` open, filled `pocket.ink`
 * closed. On a selected row's secondaryContainer fill both take
 * onSecondaryContainer, which keeps 3:1 in every theme (contrast more too).
 */
export function StatusDot({
  closed,
  selected = false,
}: {
  closed: boolean;
  selected?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        "size-status-dot shrink-0 rounded-full",
        closed
          ? selected
            ? "bg-on-secondary-container"
            : "bg-ink"
          : cx(
              "border-[1.5px]",
              selected ? "border-on-secondary-container" : "border-pencil-line",
            ),
      )}
    />
  );
}
