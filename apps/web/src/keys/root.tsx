// The app's keys around every screen that reads the local store (the (app)
// and setup layouts render it, inside their Suspense): who this browser is (the session's Pocket and device,
// read here so a known browser opens its store at once), the server's
// values for the store (POCKET_DEV_KEY outside production, the pinned
// today), whether the account is the legacy owner's (its Pocket is made by
// the phone's migration), then the client gate (gate.tsx).
import "server-only";
import {
  browserLabel,
  deviceRegisterRequestSchema,
  SESSION_COOKIE,
} from "@pocket/shared";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { pageDevKey } from "@/local/dev-key";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { registerDevice } from "@/server/devices/devices";
import { isLegacyOwner } from "@/server/legacy/owner";
import { todayOverride } from "@/server/today";
import { DEVICE_KEY_COOKIE } from "./device-cookie";
import { KeyGate } from "./gate";
import { pairingTestDoor } from "./test-door";

export async function KeyRoot({ children }: { children: ReactNode }) {
  // Per request: the session, the dev key and the pinned today.
  await connection();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? "";
  const db = getDb();
  const session = token ? await readSession(db, token) : null;
  const viewer = session ? await resolveViewer(db, session) : null;
  // A session without a device (the first page after the sign-in): a
  // browser that already keeps its pair (its public key in the cookie) is
  // registered here, before anything renders, so the page and its store
  // mount once. A browser that has none yet makes it and registers from
  // the page (`KeyGate`); a failure leaves it to the page too. The private
  // half never leaves the browser.
  let deviceId = viewer?.deviceId ?? null;
  const publicKey = jar.get(DEVICE_KEY_COOKIE)?.value ?? "";
  if (viewer && deviceId === null && publicKey !== "") {
    const input = deviceRegisterRequestSchema.safeParse({
      platform: "web",
      label: browserLabel((await headers()).get("user-agent") ?? ""),
      publicKey,
    });
    if (input.success) {
      deviceId = await registerDevice(db, viewer, token, input.data).then(
        ({ device }) => device.id,
        () => null,
      );
    }
  }
  const legacyOwner = viewer ? await isLegacyOwner(db, viewer) : false;
  return (
    <KeyGate
      known={
        viewer && deviceId ? { pocketId: viewer.pocketId, deviceId } : null
      }
      devKey={pageDevKey()}
      pinnedToday={todayOverride()}
      testDoor={pairingTestDoor()}
      legacyOwner={legacyOwner}
    >
      {children}
    </KeyGate>
  );
}
