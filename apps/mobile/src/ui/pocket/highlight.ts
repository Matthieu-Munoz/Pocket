// Where the Surligneur goes on the hero's figure (rebrand spec §
// Surligneur): its whole number. Top-level titles lost their swipe (bars
// spec B5); the month's name carries the state swipe (ui/bars).
import { type Cents, formatMoney } from "@pocket/shared";

/** The hero's figure as euros (hero size) and `,65 €` (the smaller cents style). */
export function heroParts(cents: Cents): { euros: string; rest: string } {
  const text = formatMoney(cents, { centsMode: "always" });
  const comma = text.lastIndexOf(",");
  return { euros: text.slice(0, comma), rest: text.slice(comma) };
}

/** How much of a `width`-wide band shows at `progress`: a clip from its start edge. */
export function swipeReveal(progress: number, width: number): number {
  "worklet";
  return Math.max(0, Math.min(1, progress)) * width;
}
