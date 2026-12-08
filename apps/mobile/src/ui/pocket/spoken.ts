// What TalkBack says for an amount (pocket-components § Money, Screen reader):
// built from the cents, never read from the visible text, whose narrow
// no-break spaces make TalkBack read the digit groups as separate numbers.
import type { Cents } from "@pocket/shared";
import type { AmountKind } from "../fonts";

export function spokenAmount(
  cents: Cents,
  kind: AmountKind,
  options: { plus?: boolean } = {},
): string {
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;

  let words: string;
  if (euros === 0 && rest > 0) words = `${rest} centimes`;
  else {
    words = `${euros} ${euros < 2 ? "euro" : "euros"}`;
    if (rest > 0) words += ` ${rest}`;
  }

  const sign = cents < 0 ? "moins " : cents > 0 && options.plus ? "plus " : "";
  return `${sign}${words}${kind === "planned" ? " prévus" : ""}`;
}
