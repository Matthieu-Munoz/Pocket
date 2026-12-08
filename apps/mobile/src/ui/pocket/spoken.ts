// What TalkBack says for an amount (pocket-components § Money, Screen reader):
// built from the cents, never read from the visible text, whose narrow
// no-break spaces make TalkBack read the digit groups as separate numbers.
// The words come from the shared `spokenMoney`, as on the web.
import {
  type Cents,
  type CentsMode,
  type SignMode,
  spokenMoney,
} from "@pocket/shared";
import type { AmountKind } from "../fonts";

export function spokenAmount(
  cents: Cents,
  kind: AmountKind,
  options: { sign?: SignMode; centsMode?: CentsMode } = {},
): string {
  return spokenMoney(cents, {
    planned: kind === "planned",
    sign: options.sign ?? "negativeOnly",
    centsMode: options.centsMode,
  });
}
