import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";

/**
 * What opens in place under a button (06-motion § Other changes, a group
 * expands): its height, then its words; it leaves within 150ms. Closed it is
 * hidden and inert, still mounted, so a form keeps its values. The button
 * says it: `aria-expanded`, and `aria-controls` with this `id`.
 */
export function DisclosurePanel({
  open,
  still = false,
  className,
  children,
  ...rest
}: {
  open: boolean;
  /** Closes at once: a bar under it was pressed and holds its place (useBarHold). */
  still?: boolean;
} & Omit<ComponentProps<"div">, "inert">) {
  return (
    <div
      {...rest}
      className={cx("obj-panel", className)}
      data-open={open || undefined}
      data-still={still || undefined}
      inert={!open}
    >
      <div>{children}</div>
    </div>
  );
}

/** `expand_more`, turned over while open. In a Disclosure's summary it turns by itself. */
export function Chevron({
  open = false,
  size = 20,
  className,
}: {
  open?: boolean;
  size?: 18 | 20 | 24;
  className?: string;
}) {
  return (
    <Icon
      name="expand_more"
      size={size}
      className={cx("m-chevron", open && "rotate-180", className)}
    />
  );
}

/**
 * A row that opens on its details: a native `<details>`, so the browser says
 * its state and its find-in-page still opens it. It opens as DisclosurePanel
 * does; a browser without `::details-content` opens it at once.
 */
export function Disclosure({
  summary,
  summaryClassName,
  className,
  children,
  ...rest
}: {
  /** The row, with its `Chevron` at the end or the start. */
  summary: ReactNode;
  summaryClassName?: string;
} & ComponentProps<"details">) {
  return (
    <details {...rest} className={cx("m-details", className)}>
      <summary
        className={cx(
          "state-layer focus-inset flex min-h-12.5 cursor-pointer list-none items-center gap-1.5 rounded-small [&::-webkit-details-marker]:hidden",
          summaryClassName,
        )}
      >
        {summary}
      </summary>
      <div>{children}</div>
    </details>
  );
}
