// Type roles and amount styles as React Native text styles (03-typography).
// Android uses static instances of Google Sans Flex, embedded by the expo-font
// config plugin in app.json, so each family is its file name. The weight lives
// in the instance: no `fontWeight` here, or Android would synthesize a bolder one.
import {
  type AmountStyle,
  type ObjectTypeRole,
  objectType,
  type TypeRole,
  type,
} from "@pocket/tokens";

export const FONT_FILES = [
  "PocketText-Regular",
  "PocketText-Medium",
  "PocketText-Strong",
  "PocketText-SemiBold",
  "PocketText-Pencil",
  "PocketDisplay-Round",
  "PocketNum-Medium",
  "PocketNum-SemiBold",
  "PocketNum-Pencil",
  "PocketNum-PencilLarge",
  "PocketNum-PencilSemiBold",
  "PocketNum-Bold",
  "PocketNum-Black",
  "PocketNum-PencilBlack",
  "PocketHero-SemiBold",
  "PocketHero-Medium",
  "PocketHero-Pencil",
  "PocketHero-PencilMedium",
  "PocketKey-Medium",
] as const;
export type FontFile = (typeof FONT_FILES)[number];

export type TextRoleStyle = {
  fontFamily: FontFile;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
};

/** The instance for a type role: display and headline roles use the display cut. */
function textFont(role: TypeRole): FontFile {
  if (role.startsWith("display") || role.startsWith("headline"))
    return "PocketDisplay-Round";
  const weight = type[role].fontWeight;
  if (weight >= 600) return "PocketText-SemiBold";
  if (weight >= 500) return "PocketText-Medium";
  return "PocketText-Regular";
}

export function textStyle(role: TypeRole): TextRoleStyle {
  const t = type[role];
  return {
    fontFamily: textFont(role),
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
  };
}

/** The text cut's static instance for a weight (`PocketText-Strong` is 550). */
export function textFamily(weight: number): FontFile {
  if (weight >= 600) return "PocketText-SemiBold";
  if (weight >= 550) return "PocketText-Strong";
  if (weight >= 500) return "PocketText-Medium";
  return "PocketText-Regular";
}

/**
 * A form field's value, typed or chosen: `bodyLarge` at 500, as the locks'
 * `.pick select` and `.pick input` (D16.28, FX-06). Empty, it is the
 * placeholder's: 400. `TextInput` has one font for both.
 */
export function fieldValueStyle(empty = false): TextRoleStyle {
  return {
    ...textStyle("bodyLarge"),
    fontFamily: textFamily(empty ? 400 : 500),
  };
}

/**
 * A Pocket object's type role (`objectType`: names, labels, details,
 * captions, section titles), in the text cut at its weight.
 */
export function objectTextStyle(role: ObjectTypeRole): TextRoleStyle {
  const t = objectType[role];
  return {
    fontFamily: textFamily(t.fontWeight),
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
  };
}

/**
 * An amount's cut at a weight, for an amount set inside a text role (a
 * figure in a sentence, a total in a row): ink or pencil (03-typography §
 * Pencil and ink), 600 (`strong`) or 500.
 */
export function amountFamily(kind: AmountKind, strong: boolean): FontFile {
  if (kind === "planned")
    return strong ? "PocketNum-PencilLarge" : "PocketNum-Pencil";
  return strong ? "PocketNum-SemiBold" : "PocketNum-Medium";
}

/** The hero cut, for the large balances and figures. */
export function heroFamily(kind: AmountKind): FontFile {
  return kind === "planned" ? "PocketHero-Pencil" : "PocketHero-SemiBold";
}

/** The keypad's digits. */
export const KEY_FAMILY: FontFile = "PocketKey-Medium";

/** A role's planned words, slanted as the planned amounts are. */
export const pencilTextStyle = (role: TypeRole): TextRoleStyle => ({
  ...textStyle(role),
  fontFamily: "PocketText-Pencil",
});

/** Real amounts are ink, planned ones pencil (03-typography § Pencil and ink). */
export type AmountKind = "real" | "planned";

/**
 * The amount styles `MoneyText` renders, the Pocket objects' included; hero,
 * figure, entry, key and a ticket's date have their own components.
 */
export type MoneyStyle = Extract<
  AmountStyle,
  | "display"
  | "title"
  | "body"
  | "small"
  | "caption"
  | "path"
  | "opened"
  | "level"
  | "pace"
  | "account"
  | "ticket"
  | "pot"
>;

export type AmountRoleStyle = TextRoleStyle & {
  fontVariant: ["tabular-nums"];
};

/** Weight 600; the others are 500. */
const LARGE: ReadonlySet<MoneyStyle> = new Set([
  "display",
  "title",
  "path",
  "opened",
  "level",
  "pace",
  "account",
  "ticket",
  "pot",
]);

function amountFont(
  style: MoneyStyle,
  kind: AmountKind,
  strong: boolean,
): FontFile {
  const large = strong || LARGE.has(style);
  // A Pocket object's planned amount keeps its style's weight; everywhere
  // else pencil is 50 lighter.
  if (kind === "planned" && "pencilFontWeight" in type.amount[style])
    return "PocketNum-PencilSemiBold";
  if (kind === "planned")
    return large ? "PocketNum-PencilLarge" : "PocketNum-Pencil";
  return large ? "PocketNum-SemiBold" : "PocketNum-Medium";
}

/**
 * `strong`: a total (`TotalRow`), the style's size at weight 600; in pencil
 * 550, as a planned figure is 50 lighter than its style (the objects' aside).
 */
export function amountTextStyle(
  style: MoneyStyle,
  kind: AmountKind,
  strong = false,
): AmountRoleStyle {
  const t = type.amount[style];
  return {
    fontFamily: amountFont(style, kind, strong),
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
    fontVariant: ["tabular-nums"],
  };
}

/**
 * An amount a sheet adds up to (pocket-objects § Sheet rows): `bold` for a
 * pace, `black` for the first and the last row.
 */
export function sheetAmountStyle(
  style: MoneyStyle,
  kind: AmountKind,
  weight: "semiBold" | "bold" | "black",
): AmountRoleStyle {
  const planned = kind === "planned";
  const fontFamily: FontFile =
    weight === "black"
      ? planned
        ? "PocketNum-PencilBlack"
        : "PocketNum-Black"
      : planned
        ? "PocketNum-PencilSemiBold"
        : weight === "bold"
          ? "PocketNum-Bold"
          : "PocketNum-SemiBold";
  return { ...amountTextStyle(style, kind), fontFamily };
}
