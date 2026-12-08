// Where the Surligneur goes on text (rebrand spec § Surligneur): the first
// word of a top-level title (two when the first is a lone letter), and the
// hero's whole number.
import { type Cents, formatMoney, splitTitleSwipe } from "@pocket/shared";

/**
 * The swiped part of a title and the rest, rest keeping its leading space:
 * the first word, or the first two when the first has under two letters
 * (_À venir_). The rule is shared with the web (`splitTitleSwipe`).
 */
export function splitTitle(title: string): [string, string] {
  return splitTitleSwipe(title);
}

/** The hero's figure as euros (hero size) and `,65 €` (the smaller cents style). */
export function heroParts(cents: Cents): { euros: string; rest: string } {
  const text = formatMoney(cents, { centsMode: "always" });
  const comma = text.lastIndexOf(",");
  return { euros: text.slice(0, comma), rest: text.slice(comma) };
}
