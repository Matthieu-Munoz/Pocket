// What TalkBack says for an amount (pocket-components § Money, Screen reader):
// built from the cents, never read from the visible text, whose narrow
// no-break spaces make TalkBack read the digit groups as separate numbers.
// The words come from the shared `spokenMoney`, as on the web.
import { type Cents, spokenMoney } from "@pocket/shared";
import type { AmountKind } from "../fonts";

export function spokenAmount(
  cents: Cents,
  kind: AmountKind,
  options: { plus?: boolean } = {},
): string {
  return spokenMoney(cents, {
    planned: kind === "planned",
    sign: options.plus ? "always" : "auto",
  });
}
