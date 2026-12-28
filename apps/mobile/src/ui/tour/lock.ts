// The tour's own sizes, as locked (docs/design/prototypes/decouverte,
// tour.css; 1 CSS px is 1 dp): the ones no token holds yet.
export const tourLock = {
  /** The one column, on a wide screen. */
  column: 440,
  /** A page this wide or less has the smaller sentence. */
  narrow: 360,
  /** The bar's five segments. */
  segment: { tall: 6, round: 3, apart: 5 },
  /** The sentence keeps this room: the pocket under it never moves. */
  sentence: { room: 154, over: 22, line: 37, detail: 23 },
  /** The room the pay's slip shows in, and what is left once it is in. */
  mouth: { open: 118, shut: 8 },
  pay: { from: 18, tall: 160, name: 22, amount: 42, icon: 9, blur: 18 },
  /** The pocket under the mouth. */
  front: { room: 166, foot: 34, stroke: 92 },
  line: { from: 14, to: 12 },
  months: { room: 118, first: 14, step: 12, foot: 2, corner: 10 },
  saved: { line: 52, tight: -0.025, euro: -3, down: 1.5 },
  goal: { wide: 92, tall: 72, corner: 10, arc: 34 },
  /** 10 over the button and 18 under it, less what its base takes. */
  foot: { room: 84, over: 14, under: 14 },
  sheet: { tile: 144, price: 54, verdict: 50, rail: 14, thumb: 30 },
  /** _Refaire le tour_, in Découvrir. */
  again: { arc: 26, over: 14, under: 22 },
} as const;
