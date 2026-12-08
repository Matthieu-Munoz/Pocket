import type { Metadata } from "next";
import type { ReactNode } from "react";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { Button } from "@/ui/system/button";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { Wordmark } from "@/ui/system/wordmark";

export const metadata: Metadata = { title: "Premiers pas" };

/**
 * Premiers pas on web (setup.md § Web layout): a 720px reading page on the
 * plain surface, no sidebar; the wordmark and _Terminer plus tard_ on top.
 */
export default function SetupLayout({ children }: { children: ReactNode }) {
  return (
    <SnackbarProvider>
      <div className="min-h-dvh bg-surface">
        <OfflineBanner />
        <header className="mx-auto flex w-full max-w-180 items-center justify-between px-4 pt-4 min-[600px]:px-6">
          <Wordmark className="h-7" />
          <Button variant="text" href="/plan">
            Terminer plus tard
          </Button>
        </header>
        <main className="mx-auto w-full max-w-180 px-4 pt-6 pb-16 min-[600px]:px-6">
          {children}
        </main>
      </div>
    </SnackbarProvider>
  );
}
