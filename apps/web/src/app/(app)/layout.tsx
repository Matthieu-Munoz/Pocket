import { io } from "next/cache";
import { type ReactNode, Suspense } from "react";
import { DeletionCancelledSnackbar } from "@/app/connexion/deletion-cancelled";
import { OpenSetup } from "@/app/setup/open-setup";
import { firstRunRedirect } from "@/app/setup/setup-steps";
import { KeyRoot } from "@/keys/root";
import { LocalStoreHost } from "@/local/react";
import { LocalStoreSession } from "@/local/session";
import { getDb } from "@/server/db";
import { getSetupState } from "@/server/services/setup";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { SnackbarProvider } from "@/ui/system/snackbar";

/**
 * The app: navigation (bottom bar, rail or sidebar), the offline banner and
 * the snackbar host around every page. The shell renders at once; the page
 * waits for the first-run check: a fresh account goes to Premiers pas first
 * (setup.md § Entry points), behind the browser's key (`KeyRoot`:
 * pairing.md § Web). The `modal` slot holds Add opened over the
 * current page (`@modal/(.)add`). Both read the browser's local store: one
 * host above them, told the session's Pocket and device from inside the
 * page's Suspense (`LocalStoreSession`). Add stays outside that Suspense: in
 * it, a soft navigation to /add would wait on the boundary and hold back the
 * store's updates.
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
      <LocalStoreHost>
        <NavigationShell banner={<OfflineBanner />} addHref="/add">
          {/* Nothing shows while the gate waits, but the marker keeps the
            shell's APK link hidden until the page lands, so it never jumps. */}
          <Suspense fallback={<div hidden data-skeleton="" />}>
            <LocalStoreSession>
              {/* The browser's key (keys-ux): its store opens, or the unlock
                pages take the screen; the pages stay mounted under them. */}
              <KeyRoot>
                <FirstRunGate>{children}</FirstRunGate>
              </KeyRoot>
            </LocalStoreSession>
          </Suspense>
          {modal}
        </NavigationShell>
      </LocalStoreHost>
    </SnackbarProvider>
  );
}

async function FirstRunGate({ children }: { children: ReactNode }) {
  // The setup state is read per request, never at build time.
  await io();
  // Setup not begun (nor left for later): open Premiers pas at step 1. The
  // page still renders, hidden, so `next dev` can validate it (a layout that
  // drops or throws past `children` can't be checked for instant navigation).
  const setup = firstRunRedirect(await getSetupState(getDb()));
  if (setup) {
    return (
      <>
        <OpenSetup href={setup} />
        <div hidden>{children}</div>
      </>
    );
  }
  return children;
}
