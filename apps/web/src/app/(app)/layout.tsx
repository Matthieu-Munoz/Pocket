import { type ReactNode, Suspense } from "react";
import { DeletionCancelledSnackbar } from "@/app/connexion/deletion-cancelled";
import { FirstRunGate } from "@/app/setup/first-run-gate";
import { LocalDataRoot } from "@/ui/plan/local-root";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { SnackbarProvider } from "@/ui/system/snackbar";

/**
 * The app: navigation (bottom bar, rail or sidebar), the offline banner and
 * the snackbar host around every page. The shell renders at once; the pages
 * read the local store (`LocalDataRoot`, the session's Pocket and device)
 * and wait for the first-run check: a fresh Pocket goes to Premiers pas
 * first (setup.md § Entry points). The `modal` slot holds Add opened over
 * the current page (`@modal/(.)add`).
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
      <NavigationShell banner={<OfflineBanner />} addHref="/add">
        {/* Nothing shows while the gate waits, but the marker keeps the
          shell's APK link hidden until the page lands, so it never jumps. */}
        <Suspense fallback={<div hidden data-skeleton="" />}>
          <LocalDataRoot>
            <FirstRunGate>{children}</FirstRunGate>
            {modal}
          </LocalDataRoot>
        </Suspense>
      </NavigationShell>
    </SnackbarProvider>
  );
}
