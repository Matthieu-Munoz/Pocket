import type { Metadata, Viewport } from "next";
import { Google_Sans_Flex } from "next/font/google";
import localFont from "next/font/local";
import { LocalStoreHost } from "@/local/react";
import "./globals.css";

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

export const metadata: Metadata = {
  title: { default: "Pocket", template: "%s – Pocket" },
  description: "Ton budget personnel",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${googleSansFlex.variable} ${materialSymbols.variable}`}
    >
      <body className="min-h-dvh">
        {/* The tab's one local store, above the app, Add's dialog and
          Premiers pas: a navigation between them never reopens it. */}
        <LocalStoreHost>{children}</LocalStoreHost>
      </body>
    </html>
  );
}
