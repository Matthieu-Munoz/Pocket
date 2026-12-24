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
  type PocketHomeRequest,
  type PocketInfo,
  type SyncModeRequest,
} from "@pocket/shared";
import { notFound } from "@/server/api";
import type { Viewer } from "@/server/auth/viewer";
import { listDevices, relaySeqs } from "@/server/devices/devices";
import {
  checkProof,
  NO_ROTATION,
  recordKey,
  requireProof,
  sameKey,
  verifierOf,
} from "@/server/keys/proof";
import {
  type DeviceViewer,
  LocalFirstError,
  refused,
} from "@/server/relay/http";
import { type DeviceRow, type PocketRow, pocketWrite, type Tx } from "./guard";

const { devices, keyEnvelopes, pairings, pockets, syncRecords, users } = schema;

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

const homeNotCaughtUp = (home: DeviceRow) =>
  new LocalFirstError("home_not_caught_up", homeNotCaughtUpMessage(home.label));

/**
 * The chosen home can keep the budget (design §8.3 step 1): not a copy that
 * froze (`home_stopped`), and caught up with the relay (`home_not_caught_up`),
 * read with the Pocket's row locked, so no push lands in between. A former
 * home that takes its own budget back (`ownBudget`) has pulled none of the
 * relay's rows, which are another budget's; one that pulled part of them
 * catches up first, as any home.
 */
async function checkHome(
  tx: Tx,
  pocketId: Id,
  home: DeviceRow,
  ownBudget: boolean,
): Promise<void> {
  if (home.stoppedAt !== null) {
    throw new LocalFirstError("home_stopped", homeStoppedMessage(home.label));
  }
  const { oldest, newest } = await relaySeqs(tx, pocketId);
  if (newest === null || oldest === null || home.pulledSeq >= newest) return;
  if (ownBudget && home.pulledSeq < oldest) return;
  throw homeNotCaughtUp(home);
}

/**
 * A former home took its budget back: the homes since then can't take theirs
 * back in turn. Only devices added after it lose that: one added earlier was
 * there before, and keeps its own way back to the budget it had.
 */
async function endLaterHomes(tx: Tx, home: DeviceRow): Promise<void> {
  await tx
    .update(devices)
    .set({ homeKeyVerifier: null })
    .where(
      sql`${devices.pocketId} = ${home.pocketId} and ${devices.id} <> ${home.id} and ${devices.createdAt} > (select created_at from devices where id = ${home.id})`,
    );
}

/** Marks `device` as the home that has the key of `verifier`. */
async function recordHomeKey(
  tx: Tx,
  device: DeviceRow,
  verifier: Uint8Array,
): Promise<void> {
  await tx
    .update(devices)
    .set({ homeKeyVerifier: verifier })
    .where(sql`${devices.id} = ${device.id}`);
}

/**
 * `POST pocket/sync-mode`. Off (`local`, from any device that shows the
 * Pocket's key, §8.3) names a live Android device of this Pocket as the data
 * home: it has shown the same key and passes `checkHome`. A former home may
 * also name itself with the key it had then (_Garder les données de cet
 * appareil_, §8.4): that key becomes the Pocket's, under a new epoch. Every
 * other live device is marked stopped, then the server copy is deleted.
 * Asking again for the same home deletes it again (the relay takes no push
 * in `local`, so there should be nothing), another home goes through `POST
 * pocket/home`. On (`cloud`, §8.2) only from the home device, before its
 * upload: the relay takes the envelope and records only once the mode is
 * `cloud`. Already on, it answers the Pocket as it is.
 */
export async function setSyncMode(
  db: Db,
  viewer: DeviceViewer,
  request: SyncModeRequest,
): Promise<PocketInfo> {
  return pocketWrite(db, viewer, async (tx, { pocket, device }) => {
    if (request.mode === "cloud") {
      if (pocket.syncMode === "local") {
        await turnOn(tx, pocket, device, request.proof);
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
      await turnOff(tx, pocket, device, home, request.proof);
    }
    // Again for the same home: deleted again, so the owner's confirmation
    // (_La copie chiffrée sur le serveur sera supprimée_) holds whatever
    // reached the server since.
    await deleteServerCopy(tx, pocket.id);
    return pocketInfo(tx, pocket.id);
  });
}

/**
 * The home turns sync on. Its key becomes the Pocket's: the server holds
 * nothing, so there is no other. A Pocket from before proofs gets its key
 * on record here; an older client that sends none leaves it unconfirmed.
 */
async function turnOn(
  tx: Tx,
  pocket: PocketRow,
  device: DeviceRow,
  proof: string | undefined,
): Promise<void> {
  if (pocket.homeDeviceId !== device.id) throw refused();
  const set: Partial<PocketRow> = { syncMode: "cloud", homeDeviceId: null };
  if (proof === undefined) {
    // Only an unconfirmed Pocket goes on without one (else key_refused).
    checkProof(pocket, pocket.keyEpoch, proof);
  } else {
    const verifier = verifierOf(proof);
    if (!sameKey(pocket.keyVerifier, verifier)) {
      set.keyVerifier = verifier;
      if (pocket.keyVerifier !== null) set.keyEpoch = pocket.keyEpoch + 1;
    }
    await recordKey(tx, device, verifier);
    await recordHomeKey(tx, device, verifier);
  }
  await tx.update(pockets).set(set).where(sql`${pockets.id} = ${pocket.id}`);
}

async function turnOff(
  tx: Tx,
  pocket: PocketRow,
  device: DeviceRow,
  home: DeviceRow,
  proof: string | undefined,
): Promise<void> {
  const set: Partial<PocketRow> = {
    ...NO_ROTATION,
    syncMode: "local",
    homeDeviceId: home.id,
  };
  const shown = proof === undefined ? null : verifierOf(proof);
  const takesBack =
    home.id === device.id &&
    !sameKey(shown, pocket.keyVerifier) &&
    sameKey(shown, device.homeKeyVerifier);
  if (takesBack) {
    await checkHome(tx, pocket.id, home, true);
    set.keyVerifier = shown;
    set.keyEpoch = pocket.keyEpoch + 1;
    await endLaterHomes(tx, home);
    if (shown) await recordKey(tx, device, shown);
  } else {
    const verifier = requireProof(pocket, pocket.keyEpoch, proof);
    await recordKey(tx, device, verifier);
    // Being up to date only says it pulled the rows; its key opens them.
    if (home.id !== device.id && !sameKey(home.keyVerifier, verifier)) {
      throw homeNotCaughtUp(home);
    }
    await checkHome(tx, pocket.id, home, false);
    await recordHomeKey(tx, home, verifier);
  }
  await tx
    .update(pockets)
    .set({
      ...set,
      // At least 1, never back to 0: the legacy POST sync reads
      // `last_seq > 0` as past the migration (legacy/sync.ts), and the
      // envelope it also reads goes with the server copy, so sync off then
      // on before the first upload would open it again (Phase 7, S1). The
      // relay's seqs may skip a number; pulls read ranges.
      lastSeq: Math.max(pocket.lastSeq, 1),
    })
    .where(sql`${pockets.id} = ${pocket.id}`);
  // Every other copy froze now: their pushes are refused and none can be
  // the home until it holds a new copy (design §8.3 step 4).
  await tx
    .update(devices)
    .set({ stoppedAt: sql`now()` })
    .where(
      sql`${devices.pocketId} = ${pocket.id} and ${devices.id} <> ${home.id} and ${devices.revokedAt} is null and ${devices.stoppedAt} is null`,
    );
}

/**
 * `POST pocket/home` (_Recommencer à zéro sur cet appareil_, §8.4): with sync
 * off, this Android device becomes the data home, with the key it proves.
 * Another key than the Pocket's raises the epoch: the device uses the one
 * answered. The old home learns it at its next contact, and keeps its way
 * back with its own key; a former home that comes back this way ends the
 * later homes' (`endLaterHomes`).
 */
export async function makeHome(
  db: Db,
  viewer: DeviceViewer,
  { proof }: PocketHomeRequest,
): Promise<PocketInfo> {
  return pocketWrite(db, viewer, async (tx, { pocket, device }) => {
    if (pocket.syncMode !== "local") throw refused();
    if (device.platform !== "android") throw refused();
    const verifier = verifierOf(proof);
    const isHome = pocket.homeDeviceId === device.id;
    // With no key on record, only the home is known to have the Pocket's.
    const sameAsBefore =
      pocket.keyVerifier === null
        ? isHome
        : sameKey(pocket.keyVerifier, verifier);
    if (!isHome && sameKey(device.homeKeyVerifier, verifier)) {
      await endLaterHomes(tx, device);
    }
    await tx
      .update(pockets)
      .set({
        ...NO_ROTATION,
        homeDeviceId: device.id,
        keyVerifier: verifier,
        keyEpoch: sameAsBefore ? pocket.keyEpoch : pocket.keyEpoch + 1,
      })
      .where(sql`${pockets.id} = ${pocket.id}`);
    await recordKey(tx, device, verifier);
    await recordHomeKey(tx, device, verifier);
    // Its budget starts again here: whatever froze on it is gone.
    await tx
      .update(devices)
      .set({ stoppedAt: null })
      .where(sql`${devices.id} = ${device.id}`);
    await deleteServerCopy(tx, pocket.id);
    return pocketInfo(tx, pocket.id);
  });
}
