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

/** An amount as `formatMoney` prints it: sign, grouped euros, cents, `€`. */
const SHOWN = /([+−-]?)(\d{1,3}(?: \d{3})*)(?:,(\d{2}))? €/g;

/**
 * A shared sentence that comes only as shown text (_il reste 90,70 €_,
 * _383,75 € par an_, a change's _+2 580 €_), each amount read in words from
 * the exact cents the formatter printed, its sign kept (D9). For a sentence
 * whose cents the screen holds, speak those instead.
 */
export function spokenSentence(
  text: string,
  { planned = false }: { planned?: boolean } = {},
): string {
  return text.replace(SHOWN, (_shown, sign: string, euros: string, rest) => {
    const cents = Number(euros.replace(/ /g, "")) * 100 + Number(rest ?? 0);
    return spokenMoney(sign && sign !== "+" ? -cents : cents, {
      planned,
      sign: sign === "+" ? "ledger" : "negativeOnly",
    });
  });
}
