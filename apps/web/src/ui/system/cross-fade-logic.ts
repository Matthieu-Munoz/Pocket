// Which way a shown amount changed (06-motion § Other changes): up when it
// grows. Read from the texts, as they are drawn: an expense typed in
// Activity grows though its cents go further below zero.

/** The amount a text shows, in cents; words alone (_Rien dépensé_) are 0. */
export function shownCents(text: string): number {
  const digits = /\d[\d ]*(?:,(\d{2}))?/.exec(text);
  if (!digits) return 0;
  const euros = Number(digits[0].split(",")[0]?.replace(/\D/g, ""));
  const cents = euros * 100 + Number(digits[1] ?? 0);
  return /[−-]/.test(text.slice(0, digits.index)) ? -cents : cents;
}

/** 1 when the amount grew from `from` to `to`, −1 when it shrank, 0 when it is the same. */
export function changeDirection(from: string, to: string): -1 | 0 | 1 {
  const grew = shownCents(to) - shownCents(from);
  return grew > 0 ? 1 : grew < 0 ? -1 : 0;
}
