// The two fonts every page of the site uses: the root layout's, and the
// static 500 page's (pages/).
import { Google_Sans_Flex } from "next/font/google";
import localFont from "next/font/local";

// 03-typography § Font files: Google Sans Flex with the axes Pocket uses.
const googleSansFlex = Google_Sans_Flex({
  subsets: ["latin"],
  weight: "variable",
  axes: ["opsz", "slnt", "wdth", "ROND"],
  display: "swap",
  // Next has no metrics for this family; the token's fallback stack applies.
  adjustFontFallback: false,
  variable: "--font-google-sans-flex",
});

// 07-iconography: Material Symbols Rounded, only the glyphs in ICON_NAMES,
// served by this site (ledger S6: no page reaches Google Fonts). The file is
// fetched by `src/ui/system/material-symbols/fetch.mjs`.
const materialSymbols = localFont({
  src: "../ui/system/material-symbols/material-symbols-rounded.woff2",
  weight: "400 500",
  // A glyph's name never shows while the font loads.
  display: "block",
  // An icon font has no metrics to match.
  adjustFontFallback: false,
  variable: "--font-material-symbols",
});

/** The `<html>` classes that set both families' variables. */
export const FONT_VARIABLES = `${googleSansFlex.variable} ${materialSymbols.variable}`;
