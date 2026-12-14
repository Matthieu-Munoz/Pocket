// The sync mode's flows bound to the phone (flows.ts holds the rules): the
// API client with the session, the local store's controller, SecureStore
// for the upload's resume mark, the folder picker for the plain export.
import {
  CAUGHT_UP_MS,
  type Id,
  type LocalRecord,
  type MeResponse,
  RECORD_KINDS,
} from "@pocket/shared";
import * as SecureStore from "expo-secure-store";
import { localDataPort } from "@/data/auth";
import { startLocalWithKey } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { currentKey, keysApi, phraseVault, provider } from "@/keys/services";
import { keepThisPhone, startFresh, turnSyncOff, turnSyncOn } from "./flows";
import { modeFollowUp, type PhoneModeScreen, phoneModeScreen } from "./mode";

export { exportPlainNow } from "./export-plain";

/** `GET me`: the Pocket's mode, its home and its devices. */
export const loadMe = (): Promise<MeResponse> => keysApi.me();

/** SecureStore's key of a Pocket's running upload (its keys allow `.`, `-`, `_`). */
const uploadingKey = (pocketId: Id): string => `pocket.syncUpload.${pocketId}`;

async function isUploading(pocketId: Id): Promise<boolean> {
  return (await SecureStore.getItemAsync(uploadingKey(pocketId))) === "1";
}

async function setUploading(pocketId: Id, on: boolean): Promise<void> {
  if (on) await SecureStore.setItemAsync(uploadingKey(pocketId), "1");
  else await SecureStore.deleteItemAsync(uploadingKey(pocketId));
}

export type ModeRead = {
  me: MeResponse;
  screen: PhoneModeScreen;
  /** Unsent changes of the open store (the `stopped` card). */
  unsent: number;
};

/** The Pocket's mode as the server says it, read against this phone's store. */
export async function readMode(): Promise<ModeRead> {
  const c = localController();
  const me = await keysApi.me();
  const phase = c.getPhase();
  const hasStore = phase.phase === "ready";
  const keptMode = hasStore ? await c.syncMode() : "cloud";
  const screen = phoneModeScreen({
    pocket: me.pocket,
    deviceId: me.deviceId,
    hasStore,
    keptMode,
    uploading: await isUploading(me.pocket.id),
  });
  const unsent = hasStore ? c.getSyncStatus().outbox : 0;
  return { me, screen, unsent };
}

/**
 * Reads the mode and acts on it (the watcher, at launch and when the app
 * comes back): the home keeps `local`; sync back on lets the outbox go; a
 * route when Home must give way. Resolves with the route, or null.
 */
export async function followMode(): Promise<string | null> {
  const c = localController();
  const { me, screen } = await readMode();
  const phase = c.getPhase();
  const keptMode = phase.phase === "ready" ? await c.syncMode() : "cloud";
  const { setMode, route } = modeFollowUp(
    screen,
    keptMode,
    await isUploading(me.pocket.id),
  );
  if (setMode && phase.phase === "ready") {
    // Only when it changes something: `cloud` after a refused push lifts it.
    if (setMode !== keptMode || c.getSyncStatus().state === "syncOff") {
      await c.setSyncMode(setMode);
    }
  }
  return route;
}

/** Every record of the open store, tombstones included. */
function openRecords(): LocalRecord[] {
  const phase = localController().getPhase();
  if (phase.phase !== "ready") return [];
  return RECORD_KINDS.flatMap((kind) =>
    phase.store.state.records(kind),
  ) as LocalRecord[];
}

async function turnOnDeps(onProgress: (fraction: number) => void) {
  const key = await currentKey();
  if (!key) throw new Error("sync-mode: no key on this phone");
  const c = localController();
  return {
    api: keysApi,
    provider,
    pocketId: key.pocketId,
    key: { dataKey: key.dataKey, epoch: key.epoch },
    words: async () => (await phraseVault.read(key.pocketId))?.words ?? null,
    keepWords: (words: string[]) => phraseVault.keep(key.pocketId, words),
    records: openRecords,
    setUploading: (on: boolean) => setUploading(key.pocketId, on),
    setSyncMode: (mode: "cloud" | "local") => c.setSyncMode(mode),
    onProgress,
  };
}

/** _Activer_: the upload from this phone (the data home); resumes when run again. */
export async function turnOnHere(
  onProgress: (fraction: number) => void,
): Promise<{ newWords: string[] | null }> {
  return turnSyncOn(await turnOnDeps(onProgress));
}

/** _Garder les données de cet appareil_ (the old phone). */
export async function keepThisPhoneData(
  onProgress: (fraction: number) => void,
): Promise<{ newWords: string[] | null }> {
  return keepThisPhone(await turnOnDeps(onProgress));
}

/**
 * This phone's outbox sent and its copy caught up (a complete pull within
 * `CAUGHT_UP_MS`), before the server deletes its copy.
 */
async function sentAndCaughtUp(): Promise<boolean> {
  const c = localController();
  const phase = c.getPhase();
  if (phase.phase !== "ready") return true;
  await c.sync()?.syncNow();
  const { state } = c.getSyncStatus();
  if (state !== "idle") return false;
  if ((await c.unsentCount()) > 0) return false;
  const pulled = phase.store.meta.lastPulledAt;
  if (pulled === null) return false;
  const now = Date.now() + phase.store.meta.clockOffsetMs;
  return now - Date.parse(pulled) < CAUGHT_UP_MS;
}

/** Step 3's _Désactiver_: `done`, or `notCaughtUp` (the step says so). */
export async function turnOffWith(homeId: Id): Promise<"done" | "notCaughtUp"> {
  const me = await keysApi.me();
  if (!me.deviceId) return "notCaughtUp";
  const c = localController();
  return turnSyncOff({
    api: keysApi,
    homeId,
    deviceId: me.deviceId,
    sendFirst: sentAndCaughtUp,
    setSyncMode: (mode) => c.setSyncMode(mode),
  });
}

/** _Recommencer_ (RECOMMENCER typed): this phone the home, an empty budget. */
export async function startFreshHere(): Promise<void> {
  const me = await keysApi.me();
  if (!me.deviceId) throw new Error("sync-mode: this phone isn't registered");
  const c = localController();
  await startFresh({
    api: keysApi,
    provider,
    pocketId: me.pocket.id,
    deviceId: me.deviceId,
    epoch: me.pocket.keyEpoch,
    startWithKey: (entry) => startLocalWithKey(entry),
    setSyncMode: (mode) => c.setSyncMode(mode),
  });
}

/** The backup file (device-safety's, through the auth's port); null while it isn't bound. */
export function saveBackupNow(): Promise<boolean> | null {
  return localDataPort().saveBackup?.() ?? null;
}

/** _Supprimer_ (SUPPRIMER typed): the changes that can't be sent go; the records stay. */
export function discardUnsent(): Promise<number> {
  return localController().discardUnsent("SUPPRIMER");
}

/** _Supprimer les données de cet appareil_ (typed): the store, its key, the prefs. */
export function deleteThisPhoneData(): Promise<void> {
  return localDataPort().wipe();
}
