// Who the app's local store opens for, the session's Pocket and device
// (design §5.1: every data read and write happens in the browser). Read once
// per page load from the session cookie, as the API resolves its viewer, and
// handed to the `LocalStoreHost` in the app layout. A session with no device
// yet leaves the store `locked` (keys-ux registers the device and takes the
// browser to /unlock).
import "server-only";
import { type Id, SESSION_COOKIE } from "@pocket/shared";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer, type Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { todayOverride } from "@/server/today";
import { PendingBadgeFeed } from "@/ui/bars/pending-badge-feed";
import { pageDevKey } from "./dev-key";
import { LocalStoreIdentity } from "./react";

/** The page's viewer, from the session cookie; null without a live one. */
export async function pageViewer(): Promise<Viewer | null> {
  // Per request, never prerendered: the session's clock reads the time.
  await io();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const session = await readSession(db, token);
  return session ? resolveViewer(db, session) : null;
}

/**
 * Inside the page's Suspense: hands the session's Pocket and device, with
 * the server's per-request values (POCKET_DEV_KEY outside production, the
 * E2E suite's pinned today), to the `LocalStoreHost` above the shell.
 */
export async function LocalStoreSession({ children }: { children: ReactNode }) {
  const viewer = await pageViewer();
  return (
    <>
      <LocalStoreIdentity
        // Without a viewer the proxy has already sent the page to /connexion.
        pocketId={viewer?.pocketId ?? ("" as Id)}
        deviceId={viewer?.deviceId ?? null}
        devKey={pageDevKey()}
        pinnedToday={todayOverride()}
      />
      {/* The navigation's Comptes badge, outside the host's children, reads it here. */}
      <PendingBadgeFeed />
      {children}
    </>
  );
}
