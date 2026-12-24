import type { ReactNode } from "react";
import { DeletionCancelledSnackbar } from "@/app/connexion/deletion-cancelled";
import { FirstRunGate } from "@/app/setup/first-run-gate";
import { StreamedPages } from "@/app/streamed-pages";
import { KeyRoot } from "@/keys/root";
import { PendingBadgeFeed } from "@/ui/bars/pending-badge-feed";
import { EmojiReady } from "@/ui/emoji/emoji-ready";
import { AppNavigation } from "@/ui/home/app-navigation";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { PlaceOwner } from "@/ui/pocket/place-owner";
import { ScreenArrival } from "@/ui/system/screen-arrival";
import { SnackbarProvider } from "@/ui/system/snackbar";

/**
 * The app: navigation (bottom bar, rail or sidebar), the offline banner and
 * the snackbar host around every page. The shell renders at once; the page
 * waits for the first-run check: a fresh account goes to Premiers pas first
 * (setup.md § Entry points), behind the browser's key (`KeyRoot`:
 * pairing.md § Web), which opens the tab's one local store (the root
 * layout's `LocalStoreHost`) for the session's device. The `modal` slot
 * holds Add opened over the current page (`@modal/(.)add`): it reads that
 * store too, outside the page's Suspense (in it, a soft navigation to /add
 * would wait on the boundary and hold back the store's updates).
 * `AppNavigation` puts _Tester un achat_ behind Add.
 */
export default function AppLayout({
  children,
  modal,
}: {
  children: ReactNode;
  modal: ReactNode;
}) {
  return (
    <SnackbarProvider>
      <DeletionCancelledSnackbar />
      <EmojiReady />
      {/* The navigation's Comptes badge, from the store. */}
      <PendingBadgeFeed />
      <AppNavigation banner={<OfflineBanner />} addHref="/add">
        {/* Nothing shows while the gate waits, but the marker keeps the
          shell's APK link hidden until the page lands, so it never jumps. */}
        <StreamedPages fallback={<div hidden data-skeleton="" />}>
          {/* The browser's key (keys-ux): the store opens, or the unlock
            pages take the screen; the pages stay mounted under them. */}
          <KeyRoot>
            <PlaceOwner />
            <FirstRunGate>
              {/* Once per navigation, never on back or a sync (06-motion). */}
              <ScreenArrival>{children}</ScreenArrival>
            </FirstRunGate>
          </KeyRoot>
        </StreamedPages>
        {modal}
      </AppNavigation>
    </SnackbarProvider>
  );
}
