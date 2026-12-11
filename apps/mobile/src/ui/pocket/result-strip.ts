// What the result strip shows and says (pocket-components § Result strip;
// patterns § Computed results): the amounts in a result sentence, its spoken
// label, and the pause after which the live region speaks it.
import { type Cents, MINUS, NBSP } from "@pocket/shared";
import type { AmountKind } from "../fonts";
import { NNBSP } from "./separator";
import { spokenAmount } from "./spoken";

export type ResultContent = {
  label?: string;
  amount?: Cents;
  sentence?: string;
  kind: AmountKind;
};

export type SentenceRun = { text: string; amount: boolean };

/** An amount as `formatMoney` writes it: sign, U+202F groups, cents, U+00A0 €. */
const AMOUNT = new RegExp(
  `([${MINUS}+]?)(\\d{1,3}(?:${NNBSP}\\d{3})*)(?:,(\\d{2}))?${NBSP}€`,
  "g",
);

/** A sentence cut into words and amounts, so the amounts take the money font. */
export function sentenceRuns(sentence: string): SentenceRun[] {
  const runs: SentenceRun[] = [];
  let at = 0;
  for (const match of sentence.matchAll(AMOUNT)) {
    const start = match.index;
    if (start > at)
      runs.push({ text: sentence.slice(at, start), amount: false });
    runs.push({ text: match[0], amount: true });
    at = start + match[0].length;
  }
  if (at < sentence.length)
    runs.push({ text: sentence.slice(at), amount: false });
  return runs;
}

/** The amount `formatMoney` wrote, back in cents with how its cents showed. */
function readAmount(match: RegExpMatchArray): {
  cents: Cents;
  withCents: boolean;
} {
  const [, sign = "", euros = "", rest] = match;
  const abs = Number(euros.replaceAll(NNBSP, "")) * 100 + Number(rest ?? 0);
  return {
    cents: (sign === MINUS ? -abs : abs) as Cents,
    withCents: rest !== undefined,
  };
}

/**
 * What the live region says: _À mettre de côté : 29 euros 17 prévus_, a
 * sentence with its amounts in words, or the label alone. Amounts are read
 * from their cents (spoken.ts), planned ones with _prévu(s)_.
 */
export function spokenResult({
  label,
  amount,
  sentence,
  kind,
}: ResultContent): string {
  if (sentence !== undefined)
    return sentence.replace(AMOUNT, (...args) => {
      const { cents, withCents } = readAmount(args as RegExpMatchArray);
      const sign = args[1] === "+" ? "ledger" : "negativeOnly";
      return spokenAmount(cents, kind, {
        sign,
        centsMode: withCents ? "always" : "hideZero",
      });
    });
  if (amount === undefined) return label ?? "";
  const figure = spokenAmount(amount, kind);
  return label ? `${label} : ${figure}` : figure;
}

/** The pause in typing after which the strip speaks (as the Amount display). */
export const SETTLE_MS = 600;

export type Settler<T> = { push(value: T): void; cancel(): void };

/** Hands on the last value pushed once `ms` pass without another. */
export function createSettler<T>(
  ms: number,
  settled: (value: T) => void,
): Settler<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    push(value) {
      clearTimeout(timer);
      timer = setTimeout(() => settled(value), ms);
    },
    cancel() {
      clearTimeout(timer);
    },
  };
}
