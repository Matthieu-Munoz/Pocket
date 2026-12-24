// The one way a device writes to its Pocket (security round, SD1-SD5). A
// request is authenticated when its headers arrive; its write may run much
// later (a slow body, a wait for a lock). So each write's transaction locks
// the Pocket's row, then reads the caller again: a removed device or an
// ended session writes nothing, and a removal and a write take turns.
//
// Locks are taken in one order everywhere: users, pockets, devices,
// sessions. `admin.account_command` (users, then sessions) and
// `registerDevice` (users, pockets, sessions) follow it too, so none of them
// deadlocks with another. A write that ends other sessions of the user locks
// the user's row first (`lockUser`).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import { ERROR_MESSAGES } from "@pocket/shared";
import { notFound } from "@/server/api";
import type { Viewer } from "@/server/auth/viewer";
import { setDeadlines } from "@/server/deadlines";
import {
  type DeviceViewer,
  deviceRevoked,
  LocalFirstError,
} from "@/server/relay/http";
import { withRelaySlot } from "@/server/relay/slots";

const { devices, pockets, sessions, users } = schema;

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type PocketRow = typeof pockets.$inferSelect;
export type DeviceRow = typeof devices.$inferSelect;

type Caller = { pocket: PocketRow; device: DeviceRow | null };

/**
 * One transaction with the Pocket locked and the caller read again. `device`
 * is null only for a session that has registered none.
 */
export async function pocketTransaction<T>(
  db: Db,
  viewer: Viewer,
  write: (tx: Tx, caller: Caller) => Promise<T>,
  options: { lockUser?: boolean } = {},
): Promise<T> {
  return db.transaction(async (tx) => {
    await setDeadlines(tx);
    if (options.lockUser) {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`${users.id} = ${viewer.userId}`)
        .for("update");
    }
    const [pocket] = await tx
      .select()
      .from(pockets)
      .where(sql`${pockets.id} = ${viewer.pocketId}`)
      .for("update");
    if (!pocket) throw notFound();
    const [device = null] =
      viewer.deviceId === null
        ? []
        : await tx
            .select()
            .from(devices)
            .where(
              sql`${devices.id} = ${viewer.deviceId} and ${devices.pocketId} = ${pocket.id}`,
            )
            .for("update");
    if (device && device.revokedAt !== null) throw deviceRevoked();
    if (viewer.deviceId !== null && !device) throw signedOut();
    await checkSession(tx, viewer);
    return write(tx, { pocket, device });
  });
}

const signedOut = () =>
  new LocalFirstError("unauthorized", ERROR_MESSAGES.unauthorized);

/** The caller's session still runs: signing out everywhere and a suspension end sessions, not devices. */
export async function checkSession(tx: Tx, viewer: Viewer): Promise<void> {
  const [session] = await tx
    .select({ id: sessions.id })
    .from(sessions)
    .where(
      sql`${sessions.id} = ${viewer.sessionId} and ${sessions.deviceId} is not distinct from ${viewer.deviceId} and ${sessions.expiresAt} > now()`,
    )
    .for("share");
  if (!session) throw signedOut();
}

/** `pocketTransaction` for a registered device, in one of the Pocket's slots. */
export async function pocketWrite<T>(
  db: Db,
  viewer: DeviceViewer,
  write: (
    tx: Tx,
    caller: { pocket: PocketRow; device: DeviceRow },
  ) => Promise<T>,
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  return withRelaySlot(
    viewer.pocketId,
    () =>
      pocketTransaction(db, viewer, (tx, { pocket, device }) => {
        if (!device) throw signedOut();
        return write(tx, { pocket, device });
      }),
    options.signal,
  );
}
