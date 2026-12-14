import type { Metadata, Viewport } from "next";
import { Google_Sans_Flex } from "next/font/google";
import { LocalStoreHost } from "@/local/react";
import { materialSymbolsHref } from "@/ui/system/icon-names";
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

export const metadata: Metadata = {
  title: { default: "Pocket", template: "%s – Pocket" },
  description: "Ton budget personnel",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={googleSansFlex.variable}>
      <head>
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin=""
        />
        <link rel="stylesheet" href={materialSymbolsHref()} />
      </head>
      <body className="min-h-dvh">
        {/* The tab's one local store, above the app, Add's dialog and
          Premiers pas: a navigation between them never reopens it. */}
        <LocalStoreHost>{children}</LocalStoreHost>
      </body>
    </html>
  );
}
