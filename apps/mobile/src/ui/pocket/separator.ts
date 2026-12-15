// The thousands separator on screen (03-typography § Money; visual hierarchy
// audit X3). Every app font draws U+202F at about 0,11 em (hmtx, measured 11
// December 2026; see separator.test.ts), so after a _1_ the gap all but
// vanishes and _1 800,00_ reads _1800,00_. The money text widens it with letter
// spacing on the separator alone (0,2 em at first, 0,23 em since audit R3: the
// web's 0,3 em of blank); the string keeps U+202F, so exports and spoken text
// don't change. On the emulator, at the first widening (420 dpi, 11
// December 2026), _1 800,00 €_ against _1800,00 €_: at `bodySmall` U+202F
// advanced 5 px (0,16 em ± 0,03 at 31,5 px/em) and 7 px widened; at
// `amount.display` 10 px (0,106 em) and 19 px widened (0,201 em).

/** The narrow no-break space `formatMoney` groups thousands with. */
export const NNBSP = " ";

/**
 * What the separator gains, in em: 0,1065–0,1185 em becomes 0,2265–0,2385 em.
 * With the _1_'s own side bearing that leaves at least 0,3 em of blank
 * after it in every upright cut, whatever digit follows (audit R3).
 */
export const SEPARATOR_WIDEN_EM = 0.12;

export type SeparatorPiece = { text: string; widen: boolean };

/** `text` cut around each U+202F, the separators marked to widen. */
export function separatorPieces(text: string): SeparatorPiece[] {
  const pieces: SeparatorPiece[] = [];
  text.split(NNBSP).forEach((part, i) => {
    if (i > 0) pieces.push({ text: NNBSP, widen: true });
    if (part) pieces.push({ text: part, widen: false });
  });
  return pieces;
}

/** The separator's letter spacing at `fontSize`, over the style's own. */
export function separatorSpacing(fontSize: number, letterSpacing = 0): number {
  return letterSpacing + fontSize * SEPARATOR_WIDEN_EM;
}
