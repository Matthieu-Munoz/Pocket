import type { Metadata } from "next";
import type { ReactNode } from "react";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { Wordmark } from "@/ui/system/wordmark";
import { FinishLaterButton } from "./finish-later";

export const metadata: Metadata = { title: "Premiers pas" };

/**
 * Premiers pas on web (setup.md § Web layout): a 720px reading page on the
 * tinted surface, no sidebar; the wordmark (in Encre) and _Terminer plus
 * tard_ on top.
 */
export default function SetupLayout({ children }: { children: ReactNode }) {
  return (
    <SnackbarProvider>
      <div className="min-h-dvh bg-surface">
        <OfflineBanner />
        <header className="mx-auto flex w-full max-w-180 items-center justify-between px-4 pt-4 min-[600px]:px-6">
          <Wordmark tone="primary" className="h-7" />
          <FinishLaterButton />
        </header>
        <main className="mx-auto w-full max-w-180 px-4 pt-6 pb-16 min-[600px]:px-6">
          {children}
        </main>
      </div>
    </SnackbarProvider>
  );
}
