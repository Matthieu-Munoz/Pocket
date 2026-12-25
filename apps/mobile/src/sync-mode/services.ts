// The sync mode's flows bound to the phone (flows.ts holds the rules): the
// API client with the session, the local store's controller, SecureStore
// for the upload's resume mark, the folder picker for the plain export.

import {
  CAUGHT_UP_MS,
  type Id,
  keyProofOf,
  type MeResponse,
  type OfferedRecord,
  ownsEpoch,
} from "@pocket/shared";
import {
  isConfirmWord,
  keptAsideIn,
  localDataPort,
  wordsUnnoted,
  wordsWaitIn,
} from "@/data/auth";
import {
  HOME_LABEL_PREF,
  RESTORING_PREF,
  SYNC_OFF_PENDING_PREF,
  SYNC_STOPPED_PREF,
} from "@/data/local-store/controller";
import { localController } from "@/data/local-store/device";
import { pocketRefused } from "@/data/own-answer";
import { createPhraseVault } from "@/keys/phrase-vault";
import {
  currentKey,
  ensureClaimed,
  keysApi,
  newCopyHere,
  newKeyJob,
  provider,
} from "@/keys/services";
import { keepThisPhone, startFresh, turnSyncOff, turnSyncOn } from "./flows";
import {
  modeFollowUp,
  otherHomeLabel,
  type PhoneModeScreen,
  phoneModeScreen,
  STOPPED_HERE,
  stoppedFrom,
} from "./mode";
import { isUploading, setUploading } from "./upload-mark";

export { exportPlainNow, exportUnsentNow } from "./export-plain";

/** `GET me`: the Pocket's mode, its home and its devices. */
export const loadMe = (): Promise<MeResponse> => keysApi.me();

/** What deleting this phone's data would take that exists nowhere else, or may not. */
export type Deletion = {
  /** Unsent changes, those of the copies set aside included. */
  unsent: number;
  /** Rows under an older key, which no relay has any more. */
  aside: number;
  /** 12 words kept here that nobody noted. */
  words: boolean;
  /** New words noted here aren't surely in place. */
  waits?: "unchanged" | "unsure" | null;
};

export type ModeRead = {
  me: MeResponse;
  screen: PhoneModeScreen;
  /** Unsent changes of the open store (the `stopped` card). */
  unsent: number;
  /** The phone the screen names (`otherHomeLabel`). */
  label: string;
  /** The stop came from this phone's own _Désactiver_ (the unsent card's words), or elsewhere. */
  stoppedFrom: "here" | "elsewhere" | null;
};

class ChangedStore extends Error {}

// A newer foreground check supersedes an older one. An explicit mode
// change also supersedes any read started before the person's choice.
let watchVersion = 0;
let changing = 0;

async function changeMode<T>(action: () => Promise<T>): Promise<T> {
  watchVersion++;
  changing++;
  try {
    return await action();
  } finally {
    changing--;
  }
}

// A mode response belongs to the exact open store that asked. A sign-out,
// a restore or a second sign-in can replace it while the network or local
// preferences are pending, even with the same Pocket id.
function guardStore(watch?: number) {
  const c = localController();
  const phase = c.getPhase();
  return (pocketId?: Id) => {
    if (
      (watch !== undefined && watch !== watchVersion) ||
      phase !== c.getPhase() ||
      (pocketId &&
        phase.phase === "ready" &&
        phase.store.meta.pocketId !== pocketId)
    ) {
      throw new ChangedStore("sync-mode: store changed");
    }
  };
}

/**
 * A local preference alone cannot distinguish a former home from an
 * interrupted turn-off. A fresh server read after the request ended can
 * reconcile only the copy that requested it, never another Pocket's key.
 */
async function finishTurnOff(me: MeResponse, check: () => void) {
  const c = localController();
  const raw = await c.pocketPref(SYNC_OFF_PENDING_PREF);
  if (!raw) return;
  check();
  const mark = JSON.parse(raw) as {
    epoch: number;
    device: Id;
    home: Id;
    previous: "cloud" | "local";
  };
  if (mark.device !== me.deviceId) return;
  const self = me.devices.find((d) => d.id === me.deviceId);
  const home = me.pocket.homeDevice;
  if (me.pocket.syncMode === "local" || self?.stoppedAt) {
    if (home?.id !== me.deviceId) {
      // The relay can already be back on by the time this phone opens.
      // No matching home position means keeping every own change.
      await c.keepOwnUnsent({
        pulledSeq: home?.id === mark.home ? (home.pulledSeq ?? 0) : 0,
      });
      check();
      await stopHere(home?.label ?? "", true, check);
    }
  } else {
    if (!self || self.revokedAt || mark.epoch !== me.pocket.keyEpoch) return;
    if (mark.previous === "cloud") await c.setSyncMode("cloud");
  }
  check();
  await c.setPocketPref(SYNC_OFF_PENDING_PREF, null);
}

/** The Pocket's mode as the server says it, read against this phone's store. */
export async function readMode(
  check = guardStore(watchVersion),
): Promise<ModeRead> {
  const canRecover = !changing;
  const c = localController();
  // This phone's key shown first: whatever is chosen next, the relay then
  // knows whose budget it keeps.
  await ensureClaimed();
  let me = await keysApi.me();
  check(me.pocket.id);
  const phase = c.getPhase();
  const hasStore = phase.phase === "ready";
  const stoppedThere = () =>
    me.devices.some((d) => d.id === me.deviceId && d.stoppedAt != null);
  if (me.pocket.syncMode === "cloud" && stoppedThere() && newCopyHere()) {
    // This phone joined again: the relay lets it in for its first pull.
    await ensureClaimed({ again: true });
    me = await keysApi.me();
    check(me.pocket.id);
  }
  if (canRecover && !changing && hasStore) {
    await finishTurnOff(me, check);
    check();
  }
  const keptMode = hasStore ? await c.syncMode() : "cloud";
  const stoppedBy = hasStore ? await c.pocketPref(SYNC_STOPPED_PREF) : null;
  const screen = phoneModeScreen({
    pocket: me.pocket,
    deviceId: me.deviceId,
    hasStore,
    keptMode,
    uploading: await isUploading(me.pocket.id),
    stopped: stoppedBy !== null,
    stoppedThere: stoppedThere() && !newCopyHere(),
  });
  check();
  const home = me.pocket.homeDevice;
  if (hasStore && home && home.id !== me.deviceId) {
    await c.setPocketPref(HOME_LABEL_PREF, home.label);
  }
  const remembered = hasStore ? await c.pocketPref(HOME_LABEL_PREF) : null;
  check();
  const unsent = hasStore ? c.getSyncStatus().outbox : 0;
  return {
    me,
    screen,
    unsent,
    label: otherHomeLabel(me, remembered),
    stoppedFrom: stoppedFrom(stoppedBy),
  };
}

/** Counted now, for the deletion's sheet. */
export async function deletionHere(): Promise<Deletion> {
  const port = localDataPort();
  return {
    unsent: await port.unsent(),
    aside: await keptAsideIn(port),
    words: await wordsUnnoted(port),
    waits: await wordsWaitIn(port),
  };
}

/** `deleteThisPhoneData` refused: what would be lost, for the sheet to ask with `SUPPRIMER`. */
export class DeletionNeedsConfirmation extends Error {
  constructor(readonly deletion: Deletion) {
    super("SUPPRIMER needed to delete this phone's data");
    this.name = "DeletionNeedsConfirmation";
  }
}

/**
 * Marks this phone's copy stopped (first), then keeps `local`: its runner
 * leaves the relay alone. `here`: sync turned off from this phone (its
 * unsent card says they may not have reached the home).
 */
async function stopHere(
  label: string,
  here = false,
  check = guardStore(),
): Promise<void> {
  const c = localController();
  if (c.getPhase().phase !== "ready") return;
  if (label) await c.setPocketPref(HOME_LABEL_PREF, label);
  // A stop already marked keeps where it came from.
  if ((await c.pocketPref(SYNC_STOPPED_PREF)) === null) {
    check();
    await c.setPocketPref(SYNC_STOPPED_PREF, here ? STOPPED_HERE : "1");
  }
  if ((await c.syncMode()) !== "local") {
    check();
    await c.setSyncMode("local");
  }
}

/**
 * Reads the mode and acts on it (the watcher, at launch and when the app
 * comes back): the home keeps `local`; a stopped copy is marked and stops;
 * sync back on lets the outbox go; a route when Home must give way.
 * Resolves with the route, or null.
 */
export async function followMode(): Promise<string | null> {
  if (changing) return null;
  const c = localController();
  const check = guardStore(++watchVersion);
  // A restore the app was closed in goes on: its file is asked for again.
  if (
    c.getPhase().phase === "ready" &&
    (await c.pocketPref(RESTORING_PREF)) !== null
  ) {
    if (newCopyHere()) return "/restore";
    await c.setPocketPref(RESTORING_PREF, null);
  }
  try {
    const { me, screen, label } = await readMode(check);
    check(me.pocket.id);
    const phase = c.getPhase();
    const keptMode = phase.phase === "ready" ? await c.syncMode() : "cloud";
    const { setMode, route, stop } = modeFollowUp(
      screen,
      keptMode,
      await isUploading(me.pocket.id),
    );
    check();
    if (stop) {
      await stopHere(label, false, check);
      check();
      return route;
    }
    // The home holds the budget: an old stopped mark goes (the screen never
    // shows it, and it must not come back once another phone is the home).
    if (screen === "home" && phase.phase === "ready") {
      if ((await c.pocketPref(SYNC_STOPPED_PREF)) !== null) {
        check();
        await c.setPocketPref(SYNC_STOPPED_PREF, null);
      }
    }
    if (screen === "home" && phase.phase === "ready") {
      // The Pocket went to another epoch while the budget stayed here.
      const key = await currentKey();
      if (
        key &&
        me.pocket.keyEpoch > key.epoch &&
        (await ownsEpoch(provider, keysApi, {
          epoch: me.pocket.keyEpoch,
          dataKey: key.dataKey,
        })) === true
      ) {
        check();
        if (setMode) await c.setSyncMode(setMode);
        await c.adoptEpoch(me.pocket.keyEpoch);
        return route;
      }
    }
    if (setMode && phase.phase === "ready") {
      // Only when it changes something: `cloud` after a refused push lifts it.
      if (setMode !== keptMode || c.getSyncStatus().state === "syncOff") {
        check();
        await c.setSyncMode(setMode);
      }
    }
    check();
    return route;
  } catch (error) {
    if (error instanceof ChangedStore) return null;
    throw error;
  }
}

/** Every record of the open store, tombstones and those kept aside included. */
async function openRecords(): Promise<OfferedRecord[]> {
  const phase = localController().getPhase();
  if (phase.phase !== "ready") throw new Error("sync-mode: no store open");
  // Rows this phone can't open stay kept here: there is no record to seal.
  const { records, aside } = await phase.store.carried();
  return [...records, ...aside.map((a) => a.record)] as OfferedRecord[];
}

async function turnOnDeps(onProgress: (fraction: number) => void) {
  let check = guardStore();
  const job = newKeyJob();
  const vault = createPhraseVault(job.secure);
  const key = await currentKey();
  check(key?.pocketId);
  if (!key) throw new Error("sync-mode: no key on this phone");
  const c = localController();
  return {
    api: job.api,
    provider,
    pocketId: key.pocketId,
    key: async () => {
      const now = await currentKey();
      if (now?.pocketId !== key.pocketId)
        throw new ChangedStore("sync-mode: store changed");
      return { dataKey: now.dataKey, epoch: now.epoch };
    },
    adoptEpoch: async (epoch: number) => {
      check();
      await c.adoptEpoch(epoch, job.at);
      // The store opened again at that epoch: this work goes on with it.
      check = guardStore();
    },
    words: async () => (await vault.read(key.pocketId))?.words ?? null,
    keepWords: (words: string[]) => vault.keep(key.pocketId, words),
    records: () => {
      check();
      return openRecords();
    },
    setUploading: (on: boolean) => setUploading(key.pocketId, on),
    setSyncMode: (mode: "cloud" | "local") => {
      check();
      return c.setSyncMode(mode);
    },
    onProgress,
  };
}

/** _Activer_: the upload from this phone (the data home); resumes when run again. */
export async function turnOnHere(
  onProgress: (fraction: number) => void,
): Promise<{ newWords: string[] | null }> {
  return changeMode(async () => {
    await ensureClaimed();
    return turnSyncOn(await turnOnDeps(onProgress));
  });
}

/** _Garder les données de cet appareil_ (the old phone), sync off or back on. */
export async function keepThisPhoneData(
  onProgress: (fraction: number) => void,
): Promise<{ newWords: string[] | null }> {
  return changeMode(async () => {
    const check = guardStore();
    await ensureClaimed();
    const me = await keysApi.me();
    check(me.pocket.id);
    if (!me.deviceId) throw new Error("sync-mode: this phone isn't registered");
    return keepThisPhone({
      ...(await turnOnDeps(onProgress)),
      mode: me.pocket.syncMode,
      deviceId: me.deviceId,
    });
  });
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
  // The open copy's: one set aside never goes up, whatever the mode.
  if (c.getSyncStatus().outbox > 0) return false;
  const pulled = phase.store.meta.lastPulledAt;
  if (pulled === null) return false;
  const now = Date.now() + phase.store.meta.clockOffsetMs;
  return now - Date.parse(pulled) < CAUGHT_UP_MS;
}

/**
 * Step 3's _Désactiver_: `done`, `notCaughtUp` (this phone isn't) or
 * `homeNotCaughtUp` / `homeStopped` (the server refused the chosen phone):
 * the step says so.
 */
export async function turnOffWith(
  homeId: Id,
): Promise<"done" | "notCaughtUp" | "homeNotCaughtUp" | "homeStopped"> {
  if (changing) return "notCaughtUp";
  return changeMode(async () => {
    const check = guardStore();
    const me = await keysApi.me();
    check(me.pocket.id);
    const home = me.devices.find((d) => d.id === homeId);
    if (!me.deviceId || !home) return "notCaughtUp";
    const c = localController();
    const claim = await ensureClaimed({ again: true });
    const key = await currentKey();
    const phase = c.getPhase();
    // The server then deletes its copy: this phone must read all of it, with
    // the Pocket's own key.
    if (
      claim === "other" ||
      !key ||
      phase.phase !== "ready" ||
      key.epoch !== me.pocket.keyEpoch ||
      me.pocket.pendingKeyEpoch !== null ||
      phase.store.quarantineCount > 0
    )
      return "notCaughtUp";
    const proof = await keyProofOf(provider, key.dataKey);
    const pending = await c.pocketPref(SYNC_OFF_PENDING_PREF);
    check();
    if (pending) {
      await finishTurnOff(me, check);
      check();
      if (await c.pocketPref(SYNC_OFF_PENDING_PREF)) return "notCaughtUp";
      check();
      if (me.pocket.syncMode === "local") return "done";
    }
    const result = await turnSyncOff({
      api: {
        async pocketSyncMode(request) {
          // Only reached after the home has sent its pending rows. Do not
          // ask the server to remove its copy unless this phone can first
          // persist local mode. If an answer is lost, stay local. An
          // explicit refusal lets a previously cloud-backed phone resume.
          const previous = await c.syncMode();
          check();
          await c.setPocketPref(
            SYNC_OFF_PENDING_PREF,
            JSON.stringify({
              epoch: me.pocket.keyEpoch,
              device: me.deviceId,
              home: home.id,
              previous,
            }),
          );
          check();
          await c.setSyncMode("local");
          check();
          try {
            return await keysApi.pocketSyncMode(request);
          } catch (error) {
            if (pocketRefused(error) && error.status !== 408) {
              check();
              if (previous === "cloud") await c.setSyncMode(previous);
              check();
              await c.setPocketPref(SYNC_OFF_PENDING_PREF, null);
            }
            throw error;
          }
        },
      },
      home,
      deviceId: me.deviceId,
      proof,
      adoptEpoch: (epoch) => {
        check();
        return c.adoptEpoch(epoch);
      },
      sendFirst: async () => {
        const sent = await sentAndCaughtUp();
        check();
        return sent;
      },
      setSyncMode: async (mode) => {
        check();
        if ((await c.syncMode()) !== mode) {
          check();
          await c.setSyncMode(mode);
        }
      },
      // The local-mode sign-out guard stays in place until the keep
      // finishes. A failed keep is retried by the next mode read.
      stop: async () => check(),
      keepOwnUnsent: (home) => {
        check();
        return c.keepOwnUnsent(home);
      },
    });
    if (result === "done") {
      check();
      if (home.id !== me.deviceId) await stopHere(home.label, true, check);
      check();
      await c.setPocketPref(SYNC_OFF_PENDING_PREF, null);
    }
    return result;
  });
}

/** _Recommencer_ (RECOMMENCER typed): this phone the home, an empty budget. */
export async function startFreshHere(): Promise<void> {
  return changeMode(async () => {
    const check = guardStore();
    const job = newKeyJob();
    // A budget still kept here would lose its place: its key is shown first,
    // or nothing starts (offline too).
    await ensureClaimed();
    const me = await keysApi.me();
    check(me.pocket.id);
    if (!me.deviceId) throw new Error("sync-mode: this phone isn't registered");
    await startFresh({
      api: job.api,
      provider,
      pocketId: me.pocket.id,
      deviceId: me.deviceId,
      startWithKey: (entry, mode) => {
        check();
        return localController().startWithKey(entry, mode, job.at);
      },
    });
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

/**
 * _Supprimer les données de cet appareil_, and _Ajouter cet appareil_ on a
 * stopped phone: the store, the copies set aside, the key, the prefs.
 * Counted again now: with something that exists nowhere else, only
 * `SUPPRIMER` typed (`confirm`) lets it, and only as `shown`; `DeletionNeedsConfirmation`
 * otherwise, nothing removed.
 */
export async function deleteThisPhoneData(
  confirm = "",
  shown?: Deletion,
): Promise<void> {
  const port = localDataPort();
  const remove = async () => {
    // Not countable for the sheet either, and the word typed: as asked.
    if (!shown && isConfirmWord(confirm)) return port.wipe();
    const now = await deletionHere();
    const lost =
      now.unsent > 0 || now.aside > 0 || now.words || Boolean(now.waits);
    const same =
      !shown ||
      (shown.unsent === now.unsent &&
        shown.aside === now.aside &&
        shown.words === now.words &&
        (shown.waits ?? null) === (now.waits ?? null));
    if ((lost && !isConfirmWord(confirm)) || !same)
      throw new DeletionNeedsConfirmation(now);
    await port.wipe();
  };
  if (port.withWritesPaused) await port.withWritesPaused(remove);
  else await remove();
}
