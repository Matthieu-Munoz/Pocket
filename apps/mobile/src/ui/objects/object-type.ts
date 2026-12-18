// The Pocket objects' own type scale (03-typography § Object type scale,
// `objectType.<role>` in @pocket/tokens) and the cuts their big figures use,
// as React Native text styles. As in `fonts.ts`, the weight lives in the
// static instance, so there is no `fontWeight` here.
// Wave A note: this belongs beside `textStyle` in `fonts.ts`; it lives here
// while that file is another lane's, and moves there when both are merged.
import { type ObjectTypeRole, objectType, type } from "@pocket/tokens";
import type { AmountKind, FontFile, TextRoleStyle } from "../fonts";

const TEXT_CUT: Record<number, FontFile> = {
  400: "PocketText-Regular",
  500: "PocketText-Medium",
  550: "PocketText-Strong",
  600: "PocketText-SemiBold",
};
/** The text cut's slanted instance, for planned words. */
const TEXT_PENCIL: FontFile = "PocketText-Pencil";

/** An object's words at their role: _Courses_ (`name`), a chip (`label`). */
export function objectTextStyle(role: ObjectTypeRole): TextRoleStyle {
  const t = objectType[role];
  return {
    fontFamily: TEXT_CUT[t.fontWeight] ?? "PocketText-Regular",
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
  };
}

/** The role's planned words, slanted as the planned amounts are. */
export const objectPencilStyle = (role: ObjectTypeRole): TextRoleStyle => ({
  ...objectTextStyle(role),
  fontFamily: TEXT_PENCIL,
});

const FIGURE_CUT: Record<AmountKind, Record<"whole" | "cents", FontFile>> = {
  real: { whole: "PocketHero-SemiBold", cents: "PocketHero-Medium" },
  planned: { whole: "PocketHero-Pencil", cents: "PocketHero-PencilMedium" },
};

/**
 * A big figure's cut (`wdth 110`, `ROND 100`): 600 for the euros, 550 for
 * the cents; a planned figure keeps its weight and slants.
 */
export const figureFont = (kind: AmountKind, part: "whole" | "cents") =>
  FIGURE_CUT[kind][part];

/** `amount.pocketFigure` (52 / 58) and its cents (28). */
export function pocketFigureStyle(
  kind: AmountKind,
  part: "whole" | "cents",
): TextRoleStyle {
  const t =
    part === "whole" ? type.amount.pocketFigure : type.amount.pocketFigureCents;
  return {
    fontFamily: figureFont(kind, part),
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
  };
}

/** A text cut by weight, for words a role sets at another weight. */
export const textCut = (weight: 400 | 500 | 550 | 600): FontFile =>
  TEXT_CUT[weight] ?? "PocketText-Regular";

/** A role's size and line alone, where the lock keeps another weight. */
export function objectSize(role: ObjectTypeRole): {
  fontSize: number;
  lineHeight: number;
} {
  const t = objectType[role];
  return { fontSize: t.fontSize, lineHeight: t.lineHeight };
}
