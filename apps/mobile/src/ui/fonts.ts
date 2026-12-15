// Type roles and amount styles as React Native text styles (03-typography).
// Android uses static instances of Google Sans Flex, embedded by the expo-font
// config plugin in app.json, so each family is its file name. The weight lives
// in the instance: no `fontWeight` here, or Android would synthesize a bolder one.
import { type AmountStyle, type TypeRole, type } from "@pocket/tokens";

export const FONT_FILES = [
  "PocketText-Regular",
  "PocketText-Medium",
  "PocketText-SemiBold",
  "PocketDisplay-Round",
  "PocketNum-Medium",
  "PocketNum-SemiBold",
  "PocketNum-Pencil",
  "PocketNum-PencilLarge",
  "PocketHero-SemiBold",
  "PocketHero-Medium",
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

/** Real amounts are ink, planned ones pencil (03-typography § Pencil and ink). */
export type AmountKind = "real" | "planned";

/** The amount styles `MoneyText` renders; hero, entry and key have their own components. */
export type MoneyStyle = Extract<
  AmountStyle,
  "display" | "title" | "body" | "small" | "caption"
>;

export type AmountRoleStyle = TextRoleStyle & {
  fontVariant: ["tabular-nums"];
};

const LARGE: ReadonlySet<MoneyStyle> = new Set(["display", "title"]);

function amountFont(
  style: MoneyStyle,
  kind: AmountKind,
  strong: boolean,
): FontFile {
  const large = strong || LARGE.has(style);
  if (kind === "planned")
    return large ? "PocketNum-PencilLarge" : "PocketNum-Pencil";
  return large ? "PocketNum-SemiBold" : "PocketNum-Medium";
}

/**
 * `strong`: a total (`TotalRow`), the style's size at weight 600; in pencil
 * 550, as every planned figure is 50 lighter than its style.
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
