// The local store around the pages that read it (local-first plan, Task
// WP1): the session's Pocket and device, POCKET_DEV_KEY (outside
// production) and the pinned today (E2E), read on the server per request.
// Render it inside a Suspense boundary: it reads the request's cookie.
import "server-only";
import { type Id, SESSION_COOKIE } from "@pocket/shared";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { pageDevKey } from "@/local/dev-key";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { todayOverride } from "@/server/today";
import { LocalDataProvider } from "./local-data";

async function pageViewer(): Promise<{
  pocketId: Id | null;
  deviceId: Id | null;
}> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  // The session is read per request, never prerendered (it reads the clock).
  await io();
  const db = getDb();
  const session = token ? await readSession(db, token) : null;
  const viewer = session ? await resolveViewer(db, session) : null;
  return {
    pocketId: viewer?.pocketId ?? null,
    deviceId: viewer?.deviceId ?? null,
  };
}

export async function LocalDataRoot({ children }: { children: ReactNode }) {
  const { pocketId, deviceId } = await pageViewer();
  return (
    <LocalDataProvider
      pocketId={pocketId}
      deviceId={deviceId}
      devKey={pageDevKey()}
      pinnedToday={todayOverride()}
    >
      {children}
    </LocalDataProvider>
  );
}
