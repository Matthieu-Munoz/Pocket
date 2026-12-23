// Which way a shown amount changed (06-motion § Other changes): up when it
// grows. As on the web (ui/system/cross-fade-logic), a text is read as it is
// drawn: an expense typed in Activité grows though its cents go further
// below zero.

/** The amount a text shows, in cents; words alone (_Rien dépensé_) are 0. */
function shownCents(text: string): number {
  // Its spaces are the narrow and no-break ones too.
  const digits = /\d[\d\s]*(?:,(\d{2}))?/.exec(text);
  if (!digits) return 0;
  const euros = Number(digits[0].split(",")[0]?.replace(/\D/g, ""));
  const cents = euros * 100 + Number(digits[1] ?? 0);
  return /[−-]/.test(text.slice(0, digits.index)) ? -cents : cents;
}

const sizeOf = (value: string | number) =>
  typeof value === "number" ? value : shownCents(value);

/** 1 when the value grew from `from` to `to`, −1 when it shrank, else 0. */
export function changeDirection(
  from: string | number,
  to: string | number,
): -1 | 0 | 1 {
  const grew = sizeOf(to) - sizeOf(from);
  return grew > 0 ? 1 : grew < 0 ? -1 : 0;
}
