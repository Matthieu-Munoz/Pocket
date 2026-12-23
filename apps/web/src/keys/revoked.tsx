"use client";
// _Ce navigateur a été retiré de ton Pocket._ outside the app shell.
import { SnackbarProvider } from "@/ui/system/snackbar";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { RevokedPanel } from "./unlock";

export function RevokedPage() {
  return (
    <div className="min-h-dvh bg-surface text-on-surface">
      <header className="px-6 py-4">
        <span className="flex items-center gap-2">
          <PocketGlyph tone="primary" className="h-6 w-auto" />
          <Wordmark tone="primary" className="h-6" />
        </span>
      </header>
      <main className="mx-auto max-w-180 px-6 pt-6 pb-12">
        <SnackbarProvider>
          <RevokedPanel />
        </SnackbarProvider>
      </main>
    </div>
  );
}
