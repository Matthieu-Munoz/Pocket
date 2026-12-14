// The local store around the months' pages (close, ahead, reports, check-in,
// Réglages; local-first plan, Task WM1): the session's Pocket and device,
// read at request time, then the browser's store and today. A segment
// layout renders it inside a <Suspense>. Lane-local: once one layout above
// every page mounts the store (`LocalStoreRoot` in `(app)/layout.tsx`),
// these layouts keep only `MonthsStore`.
import "server-only";
import { SESSION_COOKIE } from "@pocket/shared";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { LocalStoreRoot } from "@/local/root";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { serverToday } from "@/server/today";
import { MonthsStore } from "./months-store";

/**
 * The store for the session's device, with today. Without one (no session:
 * the proxy has already sent the page to /connexion; no device yet: the
 * first run registers it) the page keeps its loading state.
 */
export async function MonthsStoreRoot({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: ReactNode;
}) {
  // Request-time only: the session, today and the clock, never the build's.
  await io();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const db = getDb();
  const session = token ? await readSession(db, token) : null;
  const viewer = session ? await resolveViewer(db, session) : null;
  if (!viewer?.deviceId) return fallback;
  return (
    <LocalStoreRoot pocketId={viewer.pocketId} deviceId={viewer.deviceId}>
      <MonthsStore today={serverToday()}>{children}</MonthsStore>
    </LocalStoreRoot>
  );
}
