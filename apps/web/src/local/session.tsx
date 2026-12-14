// The local store's provider for the app's pages, with the session's Pocket
// and device (design §5.1: every data read and write happens in the
// browser). Read once per page load from the session cookie, as the API
// resolves its viewer. A session with no device yet gets the provider in
// `locked` (keys-ux registers the device and takes the browser to /unlock).
import "server-only";
import { type Id, SESSION_COOKIE } from "@pocket/shared";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer, type Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { PendingBadgeFeed } from "@/ui/bars/pending-badge";
import { LocalStoreRoot } from "./root";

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

export async function LocalStoreSession({ children }: { children: ReactNode }) {
  const viewer = await pageViewer();
  return (
    <LocalStoreRoot
      // Without a viewer the proxy has already sent the page to /connexion.
      pocketId={viewer?.pocketId ?? ("" as Id)}
      deviceId={viewer?.deviceId ?? null}
    >
      {/* The navigation's Comptes badge, outside the provider, reads it here. */}
      <PendingBadgeFeed />
      {children}
    </LocalStoreRoot>
  );
}
