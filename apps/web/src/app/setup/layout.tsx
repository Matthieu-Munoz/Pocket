import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StreamedPages } from "@/app/streamed-pages";
import { KeyRoot } from "@/keys/root";
import { EmojiReady } from "@/ui/emoji/emoji-ready";
import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { cx } from "@/ui/system/cx";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { SetupVisit } from "./step-motion";

export const metadata: Metadata = { title: "Premiers pas" };

/** From 600px on the tour's own ground, as locked. */
const GROUND =
  "bg-(--setup-page) [--setup-page:var(--color-surface)] medium:[--setup-page:var(--color-path)] medium:dark:[--setup-page:var(--color-surface-container-low)]";

/**
 * Premiers pas on web (onboarding design § Setup): one page as tall as the
 * window, 560px at most, each step drawing its own bar and its own foot; no
 * sidebar. The steps read and write the tab's one local store, opened behind
 * the browser's key (`KeyRoot`, as in the app): going on to the app keeps it
 * open. Back closes a dialog first, and what is typed in one is asked about,
 * as in the app.
 */
export default function SetupLayout({ children }: { children: ReactNode }) {
  return (
    <SnackbarProvider>
      <EmojiReady />
      <StreamedPages fallback={<div className={cx("min-h-dvh", GROUND)} />}>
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
    <div className={cx("flex min-h-dvh flex-col overflow-x-clip", GROUND)}>
      <SetupVisit />
      <OfflineBanner />
      <main className="mx-auto flex w-full max-w-140 flex-1 flex-col px-4">
        {children}
      </main>
    </div>
  );
}
