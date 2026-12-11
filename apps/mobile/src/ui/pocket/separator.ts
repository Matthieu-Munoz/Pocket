// The thousands separator on screen (03-typography § Money; visual hierarchy
// audit X3). Every app font draws U+202F at about 0,11 em (hmtx, measured 11
// December 2026; see separator.test.ts), so after a _1_ the gap all but
// vanishes and _1 800,00_ reads _1800,00_. The money text widens it to about
// 0,2 em with letter spacing on the separator alone; the string keeps U+202F,
// so exports and spoken text don't change. On the emulator (420 dpi, 11
// December 2026), _1 800,00 €_ against _1800,00 €_: at `bodySmall` U+202F
// advanced 5 px (0,16 em ± 0,03 at 31,5 px/em) and 7 px widened; at
// `amount.display` 10 px (0,106 em) and 19 px widened (0,201 em).

/** The narrow no-break space `formatMoney` groups thousands with. */
export const NNBSP = " ";

/** What the separator gains, in em: 0,109–0,1175 em becomes 0,199–0,2075 em. */
export const SEPARATOR_WIDEN_EM = 0.09;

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
