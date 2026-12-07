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

export function formatMoney(
  cents: Cents,
  currency = "EUR",
  locale = "fr-FR",
): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    fromCents(cents),
  );
}
