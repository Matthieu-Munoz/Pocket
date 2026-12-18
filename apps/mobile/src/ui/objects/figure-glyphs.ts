// The figure's characters with the room each one takes (pocket-objects
// § Figure button). Its digits are proportional, so the still figure and the
// one that rolls only agree if neither is kerned: both are set one character
// at a time, from this. Pure.
import { NBSP } from "@pocket/shared";
import { lock } from "@pocket/tokens";
import { NNBSP, separatorSpacing } from "../pocket/separator";
import { figureParts } from "./figure-fit";

/** The cents start this much closer to the euros, at the figure's full size. */
const CENTS_PULL = lock.size.centsPull;

export type GlyphStyle = { fontSize: number; letterSpacing: number };
export type FigureGlyph = { char: string; cents: boolean; after: number };

/** `after`: what follows the character, as letter spacing. */
export function figureGlyphs(
  text: string,
  euros: GlyphStyle,
  cents: GlyphStyle,
  layout: "hero" | "balance" = "hero",
): FigureGlyph[] {
  // Only Home uses the pulled-in comma and a narrow space before the euro.
  const parts = figureParts(text);
  const whole = [...parts.euros];
  return [
    ...whole.map((char, i) => ({
      char: layout === "hero" ? tight(char) : char,
      cents: false,
      after:
        char === NNBSP
          ? separatorSpacing(euros.fontSize, euros.letterSpacing)
          : layout === "hero" && parts.cents && i === whole.length - 1
            ? euros.letterSpacing - CENTS_PULL
            : euros.letterSpacing,
    })),
    ...[...parts.cents].map((char) => ({
      char: layout === "hero" ? tight(char) : char,
      cents: true,
      after: cents.letterSpacing,
    })),
  ];
}

/** This large, the space before € is a narrow one. */
const tight = (char: string) => (char === NBSP ? NNBSP : char);
