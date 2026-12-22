// Devices (local-first design §5.4, §6.6, §9.1): register the session's
// device, rename one, revoke one. The server keeps metadata only; the roster
// other devices trust is an encrypted record.
import { deviceVersion } from "@pocket/db/device-version";
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type Device,
  type deviceRegisterRequestSchema,
  ERROR_MESSAGES,
  type Id,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import type { z } from "zod";
import { conflict, notFound } from "@/server/api";
import { hashToken, revokeDeviceSessions } from "@/server/auth/sessions";
import type { Viewer } from "@/server/auth/viewer";
import {
  type DeviceViewer,
  LocalFirstError,
  refused,
  toBase64url,
} from "@/server/relay/http";

const { devices, pairings, pockets, sessions, syncRecords, users } = schema;

type DeviceRow = typeof devices.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * The device as its Pocket sees it. `newestSeq`: the relay's newest row's
 * `seq` for the Pocket (`relaySeqs`), null when it holds none; a device
 * is caught up once it has pulled that far, and always when there is none.
 */
export function deviceOut(row: DeviceRow, newestSeq: number | null): Device {
  return {
    id: row.id,
    platform: row.platform,
    label: row.label,
    publicKey: toBase64url(row.publicKey),
    appVersion: deviceVersion(row.platform, row.appVersion),
    createdAt: row.createdAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
    stoppedAt: row.stoppedAt?.toISOString() ?? null,
    caughtUp: newestSeq === null || row.pulledSeq >= newestSeq,
  };
}

/** The oldest and newest `seq` of the rows the relay holds for the Pocket (nulls: none). */
export async function relaySeqs(
  db: Db | Tx,
  pocketId: Id,
): Promise<{ oldest: number | null; newest: number | null }> {
  const [row] = await db
    .select({
      oldest: sql<string | null>`min(${syncRecords.seq})`,
      newest: sql<string | null>`max(${syncRecords.seq})`,
    })
    .from(syncRecords)
    .where(sql`${syncRecords.pocketId} = ${pocketId}`);
  const num = (v: string | number | null | undefined) =>
    v === null || v === undefined ? null : Number(v);
  return { oldest: num(row?.oldest), newest: num(row?.newest) };
}

/** Every device of the Pocket, revoked ones included, oldest first. */
export async function listDevices(
  db: Db | Tx,
  pocketId: Id,
): Promise<Device[]> {
  const [rows, { newest }] = await Promise.all([
    db
      .select()
      .from(devices)
      .where(sql`${devices.pocketId} = ${pocketId}`)
      .orderBy(devices.createdAt, devices.id),
    relaySeqs(db, pocketId),
  ]);
  return rows.map((row) => deviceOut(row, newest));
}

/** The Pocket's device `id`, or 404 (another Pocket's device is not found, never forbidden). */
async function pocketDevice(db: Db, pocketId: Id, id: Id): Promise<DeviceRow> {
  const [row] = await db
    .select()
    .from(devices)
    .where(sql`${devices.id} = ${id} and ${devices.pocketId} = ${pocketId}`);
  if (!row) throw notFound();
  return row;
}

/**
 * `POST devices`: registers the device and ties the session (`token`) to it.
 * A session that already has a device gets it back when the key is the same
 * (a retry), and a 409 for another key: a new device signs in again. Once
 * per session even when it asks several times at once (a browser's first
 * page and its server render, two tabs): the session's row is locked while
 * it is read, so the later asks see the device the first one made. The
 * user's row comes first, the order the console's commands lock in
 * (`admin.account_command`), so a suspension never deadlocks with it; a
 * session it ended meanwhile registers nothing.
 */
export async function registerDevice(
  db: Db,
  viewer: Viewer,
  token: string,
  input: z.output<typeof deviceRegisterRequestSchema>,
  now: Date = new Date(),
): Promise<{ device: Device; created: boolean }> {
  const publicKey = new Uint8Array(Buffer.from(input.publicKey, "base64url"));
  const { newest } = await relaySeqs(db, viewer.pocketId);
  const same = (row: DeviceRow) => {
    if (!Buffer.from(row.publicKey).equals(Buffer.from(publicKey))) {
      throw conflict(SCHEMA_MESSAGES.invalidRequest);
    }
    return { device: deviceOut(row, newest), created: false };
  };
  if (viewer.deviceId !== null) {
    return same(await pocketDevice(db, viewer.pocketId, viewer.deviceId));
  }
  return db.transaction(async (tx) => {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(sql`${users.id} = ${viewer.userId}`)
      .for("update");
    const [session] = await tx
      .select({ deviceId: sessions.deviceId })
      .from(sessions)
      .where(sql`${sessions.tokenHash} = ${hashToken(token)}`)
      .for("update");
    if (!session) {
      throw new LocalFirstError("unauthorized", ERROR_MESSAGES.unauthorized);
    }
    if (session.deviceId) {
      const [kept] = await tx
        .select()
        .from(devices)
        .where(
          sql`${devices.id} = ${session.deviceId} and ${devices.pocketId} = ${viewer.pocketId}`,
        );
      if (!kept) throw notFound();
      return same(kept);
    }
    const [row] = await tx
      .insert(devices)
      .values({
        pocketId: viewer.pocketId,
        userId: viewer.userId,
        platform: input.platform,
        label: input.label,
        publicKey,
        appVersion: deviceVersion(input.platform, input.appVersion),
        createdAt: now,
        lastSeenAt: now,
      })
      .returning();
    if (!row) throw new Error("registerDevice: insert failed");
    await tx
      .update(sessions)
      .set({ deviceId: row.id })
      .where(sql`${sessions.tokenHash} = ${hashToken(token)}`);
    return { device: deviceOut(row, newest), created: true };
  });
}

/** `PATCH devices/[id]`: _Renommer_. */
export async function renameDevice(
  db: Db,
  viewer: DeviceViewer,
  id: Id,
  label: string,
): Promise<Device> {
  await pocketDevice(db, viewer.pocketId, id);
  const [row] = await db
    .update(devices)
    .set({ label })
    .where(sql`${devices.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return deviceOut(row, (await relaySeqs(db, viewer.pocketId)).newest);
}

/**
 * `DELETE devices/[id]` (_Retirer cet appareil_, design §6.6): sets
 * `revoked_at`, deletes the device's sessions at once and its open pairings.
 * Not this device (signing out is how it leaves) nor the data home (with
 * sync off it is the only one). Revoking twice changes nothing.
 */
export async function revokeDevice(
  db: Db,
  viewer: DeviceViewer,
  id: Id,
  now: Date = new Date(),
): Promise<void> {
  const row = await pocketDevice(db, viewer.pocketId, id);
  if (id === viewer.deviceId) throw refused();
  const [pocket] = await db
    .select({ homeDeviceId: pockets.homeDeviceId })
    .from(pockets)
    .where(sql`${pockets.id} = ${viewer.pocketId}`);
  if (pocket?.homeDeviceId === id) throw refused();
  await db.transaction(async (tx) => {
    if (row.revokedAt === null) {
      await tx
        .update(devices)
        .set({ revokedAt: now })
        .where(sql`${devices.id} = ${id}`);
    }
    // Its sessions go, their hashes kept: its next request says it was
    // removed (401 device_revoked).
    await revokeDeviceSessions(tx, id, now);
    await tx.delete(pairings).where(sql`${pairings.createdByDevice} = ${id}`);
  });
}
