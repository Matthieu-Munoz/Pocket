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
  "PocketHero-Pencil",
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

/** A role's planned words, slanted as the planned amounts are. */
export const pencilTextStyle = (role: TypeRole): TextRoleStyle => ({
  ...textStyle(role),
  fontFamily: "PocketNum-Pencil",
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

/** Weight 600 (550 in pencil); the others are 500 (450). */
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
