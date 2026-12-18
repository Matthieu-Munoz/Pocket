import type { Cents } from "@pocket/shared";
import type { ReactNode } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { MoneyText } from "./money-text";

/**
 * A total and what it sums (pocket-components § Total row; audit X1): the
 * label in `titleSmall`, the amount in `amount.body` at weight 600, on the
 * same column as the amounts it adds up. Tables (the close's kinds, the year
 * grid's groups) take the two classes in their own cells.
 */
export const TOTAL_LABEL = "text-title-small text-on-surface";
export const TOTAL_AMOUNT = "text-amount-body font-semibold";

/** The menu's slot, before the amount of a `group/total` row: with a mouse it shows on hover, focus and while open; on touch always. */
export const MENU_SLOT =
  "relative z-10 -my-2 shrink-0 transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover/total:opacity-100 pointer-fine:focus-within:opacity-100 pointer-fine:has-[[aria-expanded=true]]:opacity-100";

/**
 * A total that collapses what it sums (Plan's group headers and lone bands):
 * the chevron, the icon, the name, the menu, then the amount, always last
 * (audit X2). The heading's button covers the row; what is seen is hidden
 * from the tree and the sentence read instead.
 */
export function CollapsingTotalRow({
  id,
  heading: Heading,
  label,
  spoken,
  lead,
  amount,
  size = "body",
  expanded,
  onToggle,
  menu,
  className,
}: {
  /** The heading's id, which the rows it sums are labelled by. */
  id?: string;
  heading: "h2" | "h3";
  label: string;
  spoken: string;
  /** The group's avatar, after the chevron. */
  lead?: ReactNode;
  amount: Cents;
  /** `title`: a band's subtotal, one level above its groups' totals. */
  size?: "body" | "title";
  expanded: boolean;
  onToggle: () => void;
  menu?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-total=""
      className={cx(
        "group/total flex min-h-touch-target items-center gap-x-2 px-4",
        // A band's title is never cut (_Dépenses au fil du mois_): where it
        // and the amount don't fit one line, the amount goes under it; a
        // group's neither, under 390px.
        size === "title" ? "flex-wrap" : "max-compact-small:flex-wrap",
        className,
      )}
    >
      <Heading id={id} className="absolute inset-0">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className="state-layer size-full rounded-small focus-visible:-outline-offset-2"
        >
          <span className="sr-only">{spoken}</span>
        </button>
      </Heading>
      <span aria-hidden="true" className="contents">
        <Icon
          name="expand_more"
          className={cx(
            // spring.spatial.fast; reduced motion: the chevron swaps.
            "pointer-events-none shrink-0 text-on-surface-variant motion-safe:transition-transform motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-spatial-fast",
            expanded && "rotate-180",
          )}
        />
        {lead ? (
          <span className="pointer-events-none contents">{lead}</span>
        ) : null}
        <span
          className={cx(
            "pointer-events-none min-w-0",
            size === "title"
              ? "flex-auto text-title-medium text-on-surface"
              : cx(
                  "flex-1 truncate max-compact-small:flex-auto max-compact-small:whitespace-normal",
                  TOTAL_LABEL,
                ),
          )}
        >
          {label}
        </span>
      </span>
      {menu ? <span className={MENU_SLOT}>{menu}</span> : null}
      <span aria-hidden="true" className="contents">
        <MoneyText
          cents={amount}
          style="pencil"
          size={size}
          strong={size === "body"}
          inRow
          className="pointer-events-none ms-auto shrink-0"
        />
      </span>
    </div>
  );
}
