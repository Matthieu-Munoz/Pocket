// The figure's type on its stroke (pocket-objects § Figure button): 80, 64
// from 1 000 €, 70 on a narrow pocket; then, where large text leaves no room,
// smaller by steps until the stroke fits, down to 22. Wider still, the cents
// go under the euros. Nothing is ever cut. Pure.
import type { Cents } from "@pocket/shared";
import { breakpoint, lock, type } from "@pocket/tokens";

/** Under this width the figure starts smaller. */
const NARROW = breakpoint.slim;
const LONG: Cents = 100_000;
const STEP = lock.size.fitStep;

export type FigureType = {
  euros: { fontSize: number; lineHeight: number; letterSpacing: number };
  cents: { fontSize: number };
};

/** The figure's type before any shrinking. */
export function figureType(amount: Cents, window: number): FigureType {
  const t = type.amount;
  if (Math.abs(amount) >= LONG)
    return { euros: t.figureLong, cents: t.figureCentsLong };
  if (window < NARROW)
    return { euros: t.figureNarrow, cents: t.figureCentsNarrow };
  return { euros: t.figure, cents: t.figureCents };
}

export const FIGURE_FLOOR = type.amount.figure.minFontSize;

/** The size to draw (or to measure next) for a figure `width` wide at `size`. */
export function fitFigure(size: number, width: number, room: number): number {
  if (width <= 0 || room <= 0 || width <= room) return size;
  let next = size;
  while (next > FIGURE_FLOOR && width * (next / size) > room) next -= STEP;
  return Math.max(next, FIGURE_FLOOR);
}

/**
 * The same for a figure that is mostly whole euros (the tour, Home before
 * setup): `900 €` → `900` and ` €`, the € as small as cents are.
 */
export function wholeParts(text: string): { euros: string; cents: string } {
  const parts = figureParts(text);
  if (parts.cents) return parts;
  const end = text.search(/\s*€$/);
  return end < 0
    ? parts
    : { euros: text.slice(0, end), cents: text.slice(end) };
}

/** `507,85 €` → `507` and `,85 €`. */
export function figureParts(text: string): { euros: string; cents: string } {
  const comma = text.lastIndexOf(",");
  return comma < 0
    ? { euros: text, cents: "" }
    : { euros: text.slice(0, comma), cents: text.slice(comma) };
}
