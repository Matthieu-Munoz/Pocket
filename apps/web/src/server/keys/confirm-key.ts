// The operator's side of an older Pocket's key (security round, SD2): what
// each of its devices claims, and setting the one chosen. The server never
// takes a claim by itself: any signed-in device can make one.
//
// Runs under plain Node in scripts/confirm-key.ts: no `server-only`, no `@/`
// paths.
import { type Db, schema, sql } from "@pocket/db";
import type { Id } from "@pocket/shared";

const { devices, pockets, syncRecords } = schema;

export type DeviceClaim = {
  id: Id;
  platform: string;
  /** Chosen by the device, shown quoted (`shownLabel`). */
  label: string;
  createdAt: Date;
  lastSeenAt: Date;
  state: "live" | "stopped" | "removed";
  /** The first 8 hex digits of the claimed key's verifier; null without a claim. */
  claim: string | null;
  /** The relay's rows this device wrote last. */
  rows: number;
};
export type PocketClaims = {
  id: Id;
  confirmed: boolean;
  syncMode: string;
  devices: DeviceClaim[];
};

const claimOf = (verifier: Uint8Array | null) =>
  verifier && Buffer.from(verifier).toString("hex").slice(0, 8);

/** A label as plain ASCII between quotes: nothing in it moves the cursor or reorders the line. */
export const shownLabel = (label: string): string =>
  JSON.stringify(label).replace(
    /[^\x20-\x7e\u00a1-\u00ac\u00ae-\u017f\u2019]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

/** One Pocket's claims, or every Pocket's whose key isn't confirmed. */
export async function listClaims(
  db: Db,
  which: Id | "all-unconfirmed",
): Promise<PocketClaims[]> {
  const rows = await db
    .select()
    .from(pockets)
    .where(
      which === "all-unconfirmed"
        ? sql`${pockets.keyVerifier} is null`
        : sql`${pockets.id} = ${which}`,
    )
    .orderBy(pockets.createdAt, pockets.id);
  const out: PocketClaims[] = [];
  for (const pocket of rows) {
    const found = await db
      .select({
        device: devices,
        rows: sql<number>`(select count(*)::int from ${syncRecords} where ${syncRecords.pocketId} = ${pocket.id} and ${syncRecords.deviceId} = ${devices.id})`,
      })
      .from(devices)
      .where(sql`${devices.pocketId} = ${pocket.id}`)
      .orderBy(devices.createdAt, devices.id);
    out.push({
      id: pocket.id,
      confirmed: pocket.keyVerifier !== null,
      syncMode: pocket.syncMode,
      devices: found.map(({ device, rows }) => ({
        id: device.id,
        platform: device.platform,
        label: device.label,
        createdAt: device.createdAt,
        lastSeenAt: device.lastSeenAt,
        state: device.revokedAt
          ? "removed"
          : device.stoppedAt
            ? "stopped"
            : "live",
        claim: claimOf(device.keyVerifier),
        rows,
      })),
    });
  }
  return out;
}

export type SetOutcome =
  | { ok: true; claim: string }
  | {
      ok: false;
      reason:
        | "no such Pocket"
        | "already confirmed"
        | "no such device in this Pocket"
        | "the device was removed"
        | "the device has claimed no key";
    };

/** Makes the key `deviceId` claims the Pocket's, only while the Pocket has none. */
export async function confirmClaim(
  db: Db,
  pocketId: Id,
  deviceId: Id,
): Promise<SetOutcome> {
  return db.transaction(async (tx) => {
    const [pocket] = await tx
      .select()
      .from(pockets)
      .where(sql`${pockets.id} = ${pocketId}`)
      .for("update");
    if (!pocket) return { ok: false, reason: "no such Pocket" };
    if (pocket.keyVerifier) return { ok: false, reason: "already confirmed" };
    const [device] = await tx
      .select()
      .from(devices)
      .where(
        sql`${devices.id} = ${deviceId} and ${devices.pocketId} = ${pocketId}`,
      );
    if (!device) return { ok: false, reason: "no such device in this Pocket" };
    if (device.revokedAt)
      return { ok: false, reason: "the device was removed" };
    const claim = claimOf(device.keyVerifier);
    if (!claim) return { ok: false, reason: "the device has claimed no key" };
    await tx
      .update(pockets)
      .set({ keyVerifier: device.keyVerifier })
      .where(sql`${pockets.id} = ${pocketId}`);
    return { ok: true, claim };
  });
}
