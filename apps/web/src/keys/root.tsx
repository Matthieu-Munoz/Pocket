// The app's keys around every screen that reads the local store (the (app)
// layout renders it): who this browser is (the session's Pocket and device,
// read here so a known browser opens its store at once), the server's
// values for the store (POCKET_DEV_KEY outside production, the pinned
// today), then the client gate (gate.tsx).
import "server-only";
import { SESSION_COOKIE } from "@pocket/shared";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { pageDevKey } from "@/local/dev-key";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { todayOverride } from "@/server/today";
import { KeyGate } from "./gate";
import { pairingTestDoor } from "./test-door";

export async function KeyRoot({ children }: { children: ReactNode }) {
  // Per request: the session, the dev key and the pinned today.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  const db = getDb();
  const session = token ? await readSession(db, token) : null;
  const viewer = session ? await resolveViewer(db, session) : null;
  return (
    <KeyGate
      known={
        viewer?.deviceId
          ? { pocketId: viewer.pocketId, deviceId: viewer.deviceId }
          : null
      }
      devKey={pageDevKey()}
      pinnedToday={todayOverride()}
      testDoor={pairingTestDoor()}
    >
      {children}
    </KeyGate>
  );
}
