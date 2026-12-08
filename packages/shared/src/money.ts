/**
 * Money is always stored and computed as an integer number of minor units
 * (cents). Never use floats for amounts.
 */
export type Cents = number;

export function toCents(amount: number): Cents {
  return Math.round(amount * 100);
}

export function fromCents(cents: Cents): number {
  return cents / 100;
}

/** French money formatting lives in `format/`; re-exported here under its historical name. */
export { formatMoney } from "./format/money";
