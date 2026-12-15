// Plan's 150 % threshold (audit question 10, decided 15 December): from
// there the receipt leads with _Marge prévue_ and the instalment form's
// result strip scrolls with the fields instead of being pinned. Android
// hands the scale over as a float, so it's compared to the hundredth (as
// `stacksAt`).
export function from150(fontScale: number): boolean {
  return Math.round(fontScale * 100) >= 150;
}
