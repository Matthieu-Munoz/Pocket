import { DISCOVER_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StreamedPages } from "@/app/streamed-pages";
import { KeyRoot } from "@/keys/root";
import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
import { SnackbarProvider } from "@/ui/system/snackbar";

export const metadata: Metadata = { title: DISCOVER_COPY.title };

/**
 * The tour, outside the app's shell as Premiers pas is: no navigation, the
 * tab's one local store opened behind the browser's key. It only reads
 * whether setup has begun.
 */
export default function TourLayout({ children }: { children: ReactNode }) {
  return (
    <SnackbarProvider>
      <StreamedPages fallback={<div className="min-h-dvh bg-surface" />}>
        <KeyRoot>
          <LeaveGuardProvider>{children}</LeaveGuardProvider>
        </KeyRoot>
      </StreamedPages>
    </SnackbarProvider>
  );
}
