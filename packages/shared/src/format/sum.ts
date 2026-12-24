// A sum typed or pasted in an amount field: `12+3,50`. Each term is read by
// the French parser (`parseMoney`), `+` is the only operator, and anything
// that could be read two ways is refused rather than guessed.
import { type Cents, MINUS, parseMoney } from "./money";

/**
 * A field's text, read whole after each key:
 * - `complete`: an amount or a sum, `cents` its total;
 * - `unfinished`: more keys can still make it one, so the field keeps it as
 *   typed. `cents` is what it is worth if left there (`12+3,` is 15 €), or
 *   null while it is worth nothing yet (`12+`, `1.234`, `12 5`);
 * - `refused`: no further key can make it one, bar an amount in the English
 *   way (`1,234.56`), read whole when pasted but not key by key. Keep the text and say so, or
 *   refuse the edit, but never drop the key and join what is left.
 *
 * A single amount may be negative, as `parseMoney` reads it: a field that
 * takes none checks that itself.
 */
export type SumRead =
  | { state: "complete"; cents: Cents }
  | { state: "unfinished"; cents: Cents | null }
  | { state: "refused"; cents: null };

const REFUSED: SumRead = { state: "refused", cents: null };
const waiting = (cents: Cents | null): SumRead => ({
  state: "unfinished",
  cents,
});

/** Lines and cells are never joined into one sum. */
const CELLS = /[\t\r\n]/;
/** A last group of thousands still being typed: `12 5`, `1 234 5`. */
const SPACED = /^\d{1,3}(?:[ \u00a0\u202f]\d{3})*[ \u00a0\u202f]\d{1,2}$/;
/** Groups marked by dots, their decimal comma not typed yet: `1.234`, `1.234.5`. */
const DOTTED = /^\d{1,3}(?:\.\d{3})+(?:\.\d{0,2})?$/;

/** Whether an unreadable last term can still become an amount. */
function canGoOn(term: string): boolean {
  const digits = term.startsWith("€") ? term.slice(1).trimStart() : term;
  return (
    digits === "" ||
    digits === "," ||
    digits === "." ||
    SPACED.test(digits) ||
    DOTTED.test(digits)
  );
}

/** Reads an amount or a sum, whole or still being typed. */
export function readSum(text: string): SumRead {
  const whole = text.trim();
  if (CELLS.test(whole)) return REFUSED;
  const terms = whole.split("+").map((t) => t.trim());
  const last = terms.pop() as string;
  const isSum = terms.length > 0;
  // A minus is a sign on one amount, and never an operator.
  if (isSum && /[-−]/.test(whole)) return REFUSED;

  let total: Cents = 0;
  for (const term of terms) {
    const cents = parseMoney(term);
    if (cents === null) return REFUSED;
    total += cents;
  }
  const cents = parseMoney(last);
  if (cents === null) {
    const unsigned =
      !isSum && (last.startsWith("-") || last.startsWith(MINUS))
        ? last.slice(1)
        : last;
    return canGoOn(unsigned) ? waiting(null) : REFUSED;
  }
  total += cents;
  if (!Number.isSafeInteger(total)) return REFUSED;
  return /[.,]$/.test(last)
    ? waiting(total)
    : { state: "complete", cents: total };
}

/** `12+3,50` in cents (1550), or null when it isn't an amount or a sum. */
export function sumAmounts(text: string): Cents | null {
  return readSum(text).cents;
}

/**
 * What the line under a field says of `text`: the total of a sum, null for
 * anything else. `last` is what it said before this key: a sum left
 * incomplete again (`12+3` then `12+`) keeps it.
 */
export function sumTotal(text: string, last: Cents | null): Cents | null {
  if (!text.includes("+")) return null;
  const read = readSum(text);
  if (read.state === "refused") return null;
  return read.cents ?? last;
}
