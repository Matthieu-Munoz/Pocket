"use client";

import { type Cents, formatMoney } from "@pocket/shared";
import type { CSSProperties } from "react";
import { cx } from "@/ui/system/cx";
import { useCount } from "./use-count";

/** Near enough the widths of the figure's glyphs, in em, to fit its size. */
const widthOf = (text: string) =>
  [...text].reduce(
    (sum, c) => sum + (/\d/.test(c) ? 0.66 : c === "€" ? 0.7 : 0.2),
    0,
  );

/** `600` and ` €`: at the figure's size, the space before € is the narrow one. */
function partsOf(cents: Cents) {
  const text = formatMoney(Math.abs(cents)).replace("\u00a0€", "\u202f€");
  const comma = text.indexOf(",");
  const end = comma < 0 ? text.length - 2 : comma;
  return { euros: text.slice(0, end), cents: text.slice(end) };
}

/** `dry`: nothing in the pocket yet; `short`: it doesn't reach the month's end. */
export type FigureLook = "swipe" | "short" | "dry";

/**
 * The pocket's figure, as Home draws it, with the count the tour's gestures
 * move: the pay goes in, a colour takes its part, the example empties. The
 * number a screen reader finds is the one it is going to, and nothing speaks
 * it: the sentence does.
 */
export function TourFigure({
  value,
  look,
  held,
  scope,
  drying,
}: {
  value: Cents;
  look: FigureLook;
  /** A finger is colouring a line: the figure goes down with it. */
  held: boolean;
  scope: number;
  /** The end: the figure falls to 0 and the stroke dries. */
  drying: boolean;
}) {
  const shown = useCount(value, { held, scope, drains: drying });
  const { euros, cents } = partsOf(shown);
  return (
    <p
      className="mt-2"
      data-figure={look}
      data-drying={drying || undefined}
      data-tour-figure=""
    >
      <span
        aria-hidden
        data-long={euros.replace(/\D/g, "").length > 3 || undefined}
        className={cx(
          "obj-swipe obj-sized",
          look === "swipe" && "text-on-hero-swipe",
        )}
        style={
          {
            "--euros": widthOf(euros).toFixed(2),
            "--cents": widthOf(cents).toFixed(2),
          } as CSSProperties
        }
      >
        <span className="obj-stroke" />
        <span className="obj-figure-text flex flex-wrap items-baseline whitespace-nowrap">
          <span>{euros}</span>
          <span className="obj-figure-cents">{cents}</span>
        </span>
      </span>
      <span className="sr-only">{formatMoney(Math.abs(value))}</span>
    </p>
  );
}
