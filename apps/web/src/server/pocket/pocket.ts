// The Pocket as its devices see it, `GET me`, and the data home (local-first
// design §8): Cloud Sync on and off, and "start fresh here" (§8.4). The
// server knows only the mode, the home device and the key epochs (§9.1).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  homeNotCaughtUpMessage,
  homeStoppedMessage,
  type Id,
  type MeResponse,
  type PocketInfo,
  type SyncModeRequest,
} from "@pocket/shared";
import { notFound } from "@/server/api";
import type { Viewer } from "@/server/auth/viewer";
import { listDevices, relaySeqs } from "@/server/devices/devices";
import {
  type DeviceViewer,
  LocalFirstError,
  refused,
} from "@/server/relay/http";

const { devices, keyEnvelopes, pairings, pockets, syncRecords, users } = schema;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The Pocket's mode, home device and epochs. */
export async function pocketInfo(
  db: Db | Tx,
  pocketId: Id,
): Promise<PocketInfo> {
  const [pocket] = await db
    .select()
    .from(pockets)
    .where(sql`${pockets.id} = ${pocketId}`);
  if (!pocket) throw notFound();
  let homeDevice: PocketInfo["homeDevice"] = null;
  if (pocket.syncMode === "local" && pocket.homeDeviceId !== null) {
    const [home] = await db
      .select()
      .from(devices)
      .where(sql`${devices.id} = ${pocket.homeDeviceId}`);
    if (home) {
      homeDevice = {
        id: home.id,
        platform: home.platform,
        label: home.label,
        lastSeenAt: home.lastSeenAt.toISOString(),
        pulledSeq: home.pulledSeq,
      };
    }
  }
  return {
    id: pocket.id,
    syncMode: pocket.syncMode,
    homeDevice,
    keyEpoch: pocket.keyEpoch,
    pendingKeyEpoch: pocket.pendingKeyEpoch,
  };
}

/** `GET me`: the user, their Pocket, its devices and this session's device. */
export async function me(db: Db, viewer: Viewer): Promise<MeResponse> {
  const [user] = await db
    .select()
    .from(users)
    .where(sql`${users.id} = ${viewer.userId}`);
  if (!user) throw notFound();
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      pictureUrl: user.pictureUrl,
    },
    pocket: await pocketInfo(db, viewer.pocketId),
    devices: await listDevices(db, viewer.pocketId),
    deviceId: viewer.deviceId,
  };
}

/** The server copy goes with Cloud Sync (§8.3 step 3): records, envelopes, open pairings. */
async function deleteServerCopy(tx: Tx, pocketId: Id): Promise<void> {
  await tx
    .delete(schema.syncParts)
    .where(sql`${schema.syncParts.pocketId} = ${pocketId}`);
  await tx
    .delete(syncRecords)
    .where(sql`${syncRecords.pocketId} = ${pocketId}`);
  await tx
    .delete(keyEnvelopes)
    .where(sql`${keyEnvelopes.pocketId} = ${pocketId}`);
  await tx.delete(pairings).where(sql`${pairings.pocketId} = ${pocketId}`);
}

/** The Pocket's row, locked until the transaction ends. */
async function lockPocket(tx: Tx, pocketId: Id) {
  const [pocket] = await tx
    .select()
    .from(pockets)
    .where(sql`${pockets.id} = ${pocketId}`)
    .for("update");
  if (!pocket) throw notFound();
  return pocket;
}

/**
 * The chosen home can keep the budget (design §8.3 step 1): not a copy that
 * froze (`home_stopped`), and caught up with the relay (`home_not_caught_up`),
 * read with the Pocket's row locked, so no push lands in between. A device
 * choosing itself that holds none of the relay's rows (it pulled up to
 * before the oldest) keeps its own budget over them on purpose (_Garder les
 * données de cet appareil_, §8.4); one that pulled part of them catches up
 * first, as any home.
 */
async function checkHome(
  tx: Tx,
  pocketId: Id,
  home: typeof devices.$inferSelect,
  callerId: Id,
): Promise<void> {
  if (home.stoppedAt !== null) {
    throw new LocalFirstError("home_stopped", homeStoppedMessage(home.label));
  }
  const { oldest, newest } = await relaySeqs(tx, pocketId);
  if (newest === null || oldest === null || home.pulledSeq >= newest) return;
  if (home.id === callerId && home.pulledSeq < oldest) return;
  throw new LocalFirstError(
    "home_not_caught_up",
    homeNotCaughtUpMessage(home.label),
  );
}

/**
 * `POST pocket/sync-mode`. Off (`local`, from any device, §8.3) names a live
 * Android device of this Pocket as the data home (`checkHome`), marks every
 * other live device stopped, then deletes the server copy; asking again for the same home deletes it again (the relay takes no
 * push in `local`, so there should be nothing), another home goes through
 * `POST pocket/home`. On (`cloud`, §8.2) only from the home device, before
 * its upload: the relay takes the envelope and records only once the mode
 * is `cloud`. Already on, it answers the Pocket as it is.
 */
export async function setSyncMode(
  db: Db,
  viewer: DeviceViewer,
  request: SyncModeRequest,
): Promise<PocketInfo> {
  return db.transaction(async (tx) => {
    const pocket = await lockPocket(tx, viewer.pocketId);
    if (request.mode === "cloud") {
      if (pocket.syncMode === "local") {
        if (pocket.homeDeviceId !== viewer.deviceId) throw refused();
        await tx
          .update(pockets)
          .set({ syncMode: "cloud", homeDeviceId: null })
          .where(sql`${pockets.id} = ${pocket.id}`);
      }
      return pocketInfo(tx, pocket.id);
    }

    const [home] = await tx
      .select()
      .from(devices)
      .where(
        sql`${devices.id} = ${request.homeDeviceId} and ${devices.pocketId} = ${pocket.id} and ${devices.revokedAt} is null`,
      );
    if (!home) throw notFound();
    if (home.platform !== "android") throw refused();
    if (pocket.syncMode === "local") {
      if (pocket.homeDeviceId !== home.id) throw refused();
    } else {
      await checkHome(tx, pocket.id, home, viewer.deviceId);
      await tx
        .update(pockets)
        .set({
          syncMode: "local",
          homeDeviceId: home.id,
          pendingKeyEpoch: null,
          // At least 1, never back to 0: the legacy POST sync reads
          // `last_seq > 0` as past the migration (legacy/sync.ts), and the
          // envelope it also reads goes with the server copy below, so sync
          // off then on before the first upload would open it again (Phase
          // 7, S1). The relay's seqs may skip a number; pulls read ranges.
          lastSeq: sql`greatest(${pockets.lastSeq}, 1)`,
        })
        .where(sql`${pockets.id} = ${pocket.id}`);
      // Every other copy froze now: their pushes are refused and none can
      // be the home until it holds a new copy (design §8.3 step 4).
      await tx
        .update(devices)
        .set({ stoppedAt: sql`now()` })
        .where(
          sql`${devices.pocketId} = ${pocket.id} and ${devices.id} <> ${home.id} and ${devices.revokedAt} is null and ${devices.stoppedAt} is null`,
        );
    }
    // Again for the same home: deleted again, so the owner's confirmation
    // (_La copie chiffrée sur le serveur sera supprimée_) holds whatever
    // reached the server since.
    await deleteServerCopy(tx, pocket.id);
    return pocketInfo(tx, pocket.id);
  });
}

/**
 * `POST pocket/home` (_Recommencer à zéro sur cet appareil_, §8.4): with sync
 * off, this Android device becomes the data home. The old home learns it at
 * its next contact.
 */
export async function makeHome(
  db: Db,
  viewer: DeviceViewer,
): Promise<PocketInfo> {
  return db.transaction(async (tx) => {
    const pocket = await lockPocket(tx, viewer.pocketId);
    if (pocket.syncMode !== "local") throw refused();
    const [device] = await tx
      .select({ platform: devices.platform })
      .from(devices)
      .where(sql`${devices.id} = ${viewer.deviceId}`);
    if (device?.platform !== "android") throw refused();
    await tx
      .update(pockets)
      .set({ homeDeviceId: viewer.deviceId })
      .where(sql`${pockets.id} = ${pocket.id}`);
    // Its budget starts again here: whatever froze on it is gone.
    await tx
      .update(devices)
      .set({ stoppedAt: null })
      .where(sql`${devices.id} = ${viewer.deviceId}`);
    await deleteServerCopy(tx, pocket.id);
    return pocketInfo(tx, pocket.id);
  });
}
