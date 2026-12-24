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

/**
 * A relay transaction never holds its connection for long: a lock it can't
 * have in 3 s, or a statement over 15 s, ends it with a 429 the client
 * retries (`viewerRoute`).
 */
export async function setDeadlines(tx: Tx): Promise<void> {
  await tx.execute(
    sql`select set_config('lock_timeout', '3s', true), set_config('statement_timeout', '15s', true)`,
  );
}

export async function pocketWrite<T>(
  db: Db,
  viewer: DeviceViewer,
  write: (
    tx: Tx,
    caller: { pocket: PocketRow; device: DeviceRow },
  ) => Promise<T>,
  options: { lockUser?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  return withRelaySlot(
    viewer.pocketId,
    () =>
      db.transaction(async (tx) => {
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
        const [device] = await tx
          .select()
          .from(devices)
          .where(
            sql`${devices.id} = ${viewer.deviceId} and ${devices.pocketId} = ${pocket.id}`,
          )
          .for("update");
        if (device && device.revokedAt !== null) throw deviceRevoked();
        // Signing out everywhere and a suspension end sessions, not devices.
        const [session] = await tx
          .select({ id: sessions.id })
          .from(sessions)
          .where(
            sql`${sessions.id} = ${viewer.sessionId} and ${sessions.deviceId} = ${viewer.deviceId} and ${sessions.expiresAt} > now()`,
          )
          .for("share");
        if (!device || !session) {
          throw new LocalFirstError(
            "unauthorized",
            ERROR_MESSAGES.unauthorized,
          );
        }
        return write(tx, { pocket, device });
      }),
    options.signal,
  );
}
