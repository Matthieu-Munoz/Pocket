"use client";

import { reachedNoServer, ServerErrorPage } from "@/ui/pocket/server-error";
import { FONT_VARIABLES } from "./fonts";
import "./globals.css";

/**
 * The root layout itself failed (error.md § global-error): this replaces
 * it, so it draws its own French document with Pocket's styles and fonts,
 * then the same page as every boundary (RC21, WX16).
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="fr" className={FONT_VARIABLES}>
      <body className="min-h-dvh">
        <title>Pocket</title>
        <ServerErrorPage server={reachedNoServer(error)} onRetry={retry} />
      </body>
    </html>
  );
}
