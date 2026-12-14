// The app's keys around every screen that reads the local store (the (app)
// layout renders it): who this browser is (the session's Pocket and device,
// read here so a known browser opens its store at once), the server's
// values for the store (POCKET_DEV_KEY outside production, the pinned
// today), then the client gate (gate.tsx).
import "server-only";
import { generateKeyPairSync } from "node:crypto";
import { browserLabel, SESSION_COOKIE } from "@pocket/shared";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { pageDevKey } from "@/local/dev-key";
import { readSession } from "@/server/auth/sessions";
import { resolveViewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { registerDevice } from "@/server/devices/devices";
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
  // A session without a device (the first page after the sign-in): this
  // browser is registered here, before anything renders, so the page and
  // its store mount once. Its public key is an identifier only (no key is
  // ever wrapped to it; pairing uses the code's own pair): the private half
  // is not kept. A failure leaves it to the page (`KeyGate`).
  let deviceId = viewer?.deviceId ?? null;
  if (viewer && deviceId === null) {
    const label = browserLabel((await headers()).get("user-agent") ?? "");
    deviceId = await registerDevice(db, viewer, token, {
      platform: "web",
      label,
      publicKey: x25519PublicKey(),
      appVersion: null,
    }).then(
      ({ device }) => device.id,
      () => null,
    );
  }
  return (
    <KeyGate
      known={
        viewer && deviceId ? { pocketId: viewer.pocketId, deviceId } : null
      }
      devKey={pageDevKey()}
      pinnedToday={todayOverride()}
      testDoor={pairingTestDoor()}
    >
      {children}
    </KeyGate>
  );
}

/** A fresh X25519 public key, base64url (32 bytes). */
function x25519PublicKey(): string {
  const { publicKey } = generateKeyPairSync("x25519");
  return publicKey.export({ format: "jwk" }).x as string;
}
