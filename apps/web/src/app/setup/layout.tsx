import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StreamedPages } from "@/app/streamed-pages";
import { KeyRoot } from "@/keys/root";
import { EmojiReady } from "@/ui/emoji/emoji-ready";
import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { FinishLaterButton } from "./finish-later";
import { SetupVisit } from "./step-motion";

export const metadata: Metadata = { title: "Premiers pas" };

/**
 * Premiers pas on web (setup.md § Web layout): a 720px reading page on the
 * tinted surface, no sidebar; the sidebar's lockup (the pocket mark with its
 * Surligneur bar and the wordmark in Encre, 20px) and _Terminer plus tard_ on
 * top. _Aller au contenu_ comes first, as in the app shell. The steps read
 * and write the tab's one local store, opened behind the browser's key
 * (`KeyRoot`, as in the app): going on to the app keeps it open. Back closes
 * a dialog first, and what is typed in one is asked about, as in the app.
 */
export default function SetupLayout({ children }: { children: ReactNode }) {
  return (
    <SnackbarProvider>
      <EmojiReady />
      <StreamedPages fallback={<div className="min-h-dvh bg-surface" />}>
        <KeyRoot>
          <LeaveGuardProvider>
            <SetupPage>{children}</SetupPage>
          </LeaveGuardProvider>
        </KeyRoot>
      </StreamedPages>
    </SnackbarProvider>
  );
}

function SetupPage({ children }: { children: ReactNode }) {
  return (
    // A step slides in from past the edge: the page doesn't scroll sideways.
    <div className="min-h-dvh overflow-x-clip bg-surface">
      <SetupVisit />
      <a
        href="#contenu"
        className="sr-only z-(--z-gate) rounded-full bg-primary-container px-4 py-2.5 text-label-large text-on-primary-container focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
      >
        Aller au contenu
      </a>
      <OfflineBanner />
      <header className="mx-auto flex w-full max-w-180 items-center justify-between max-narrow:flex-wrap px-4 pt-4 medium:px-6 expanded:px-8">
        <span className="flex items-center gap-2">
          <PocketGlyph bar className="size-wordmark-sidebar" />
          <Wordmark tone="primary" />
        </span>
        <FinishLaterButton />
      </header>
      <main
        id="contenu"
        tabIndex={-1}
        className="mx-auto w-full max-w-180 px-4 pt-6 pb-16 outline-none medium:px-6 expanded:px-8"
      >
        {children}
      </main>
    </div>
  );
}
