import { colors } from "@pocket/tokens";
import type { Metadata, Viewport } from "next";
import { LocalStoreHost } from "@/local/react";
import { TooltipDismissal } from "@/ui/system/tooltip-dismissal";
import { FONT_VARIABLES } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Pocket", template: "%s – Pocket" },
  description: "Ton budget personnel",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  // The window's own bar, once installed (manifest.ts), as the page under it.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: colors.light.surface },
    { media: "(prefers-color-scheme: dark)", color: colors.dark.surface },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={FONT_VARIABLES}>
      <body className="min-h-dvh">
        {/* The tab's one local store, above the app, Add's dialog and
          Premiers pas: a navigation between them never reopens it. */}
        <TooltipDismissal />
        <LocalStoreHost>{children}</LocalStoreHost>
      </body>
    </html>
  );
}
