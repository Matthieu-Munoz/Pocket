import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { firstLoginRedirect } from "@/app/setup/setup-steps";
import { getPageSession } from "@/server/auth/page";
import { getDb } from "@/server/db";
import { getSetupState } from "@/server/services/setup";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { RedirectToLogin } from "@/ui/system/redirect-to-login";
import { SnackbarProvider } from "@/ui/system/snackbar";

/**
 * The signed-in app: navigation (bottom bar, rail or sidebar), the offline
 * banner and the snackbar host around every page. The shell renders at once;
 * the page waits for the session check, which sends an expired session to
 * /login?next=<page>&expired=1. Pages that read data also call
 * requirePageSession themselves (a layout doesn't stop its pages rendering).
 * A fresh account goes to Premiers pas first (setup.md § Entry points).
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SnackbarProvider>
      <NavigationShell banner={<OfflineBanner />}>
        <Suspense fallback={null}>
          <SessionGate>{children}</SessionGate>
        </Suspense>
      </NavigationShell>
    </SnackbarProvider>
  );
}

async function SessionGate({ children }: { children: ReactNode }) {
  const session = await getPageSession();
  if (!session) return <RedirectToLogin />;
  // Setup not begun (nor left for later): open Premiers pas at step 1.
  const setup = firstLoginRedirect(await getSetupState(getDb()));
  if (setup) redirect(setup);
  return children;
}
