// Where the Surligneur goes on text (rebrand spec § Surligneur): the first
// word of a top-level title, and the hero's whole number.
import { type Cents, formatMoney } from "@pocket/shared";

/** The first word (swiped) and the rest of a title, rest keeping its leading space. */
export function splitTitle(title: string): [string, string] {
  const space = title.indexOf(" ");
  return space < 0 ? [title, ""] : [title.slice(0, space), title.slice(space)];
}

/** The hero's figure as euros (hero size) and `,65 €` (the smaller cents style). */
export function heroParts(cents: Cents): { euros: string; rest: string } {
  const text = formatMoney(cents, { decimals: "always" });
  const comma = text.lastIndexOf(",");
  return { euros: text.slice(0, comma), rest: text.slice(comma) };
}
