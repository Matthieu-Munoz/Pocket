// Launch: the local store and the session meet (local-first, wave LB). The
// root layout imports this module once. It binds the store to the auth
// (`bindLocalData`: unsent count, push, mode, wipe) and the session's token
// to the relay (`setLocalSession`), and lets the outbox go again after a new
// sign-in. Nothing opens here: the controller is created and opened on
// first use (a screen, or the account section asking what a sign-out would
// lose).
//
// The old cache (`pocket.db`) is bound too while it is on the phone: its
// queue's unsent operations count for the sign-out, and the wipe empties
// it (old-cache.ts). The launch deletes the file once the owner's migration
// no longer needs it (`retireOldCache`: the migration done, or none begun
// and nothing of Phase 6 in it); never before.
import { type LocalRecord, RECORD_KINDS } from "@pocket/shared";
import { deleteDatabaseAsync } from "expo-sqlite";
import { createMigrationProgress } from "@/keys/migration-progress";
import { createPhraseVault } from "@/keys/phrase-vault";
import { createRotationStore } from "@/keys/rotation-store";
import { rotationAtSignOut } from "@/keys/saved-rotation";
import {
  currentKey,
  ensureClaimed,
  finishWords,
  heldKey,
  keysApi,
  otherDevices,
  provider,
  unnotedWords,
  watchWords,
  wordsWait,
} from "@/keys/services";
import { forgetDeviceKey } from "@/keys/this-device";
import { createPendingWords } from "@/keys/words-change";
import { saveBackup } from "@/safety/services";
import { onlyRecords } from "@/sync-mode/unsent-export";
import { forgetUpload } from "@/sync-mode/upload-mark";
import { keptDraft } from "@/ui/add/kept-draft-device";
import { prepareLocalExport } from "@/ui/settings/local-export";
import {
  auth,
  bindLocalData,
  getSessionToken,
  onUnauthorized,
  type SessionState,
} from "../auth";
import { pickExportFolder, saveExport } from "../export-device";
import { runBudgetRemoved } from "../signed-out";
import { deviceToday } from "../today";
import { localDataPortOf, type OldCachePort } from "./data-port";
import { localController, setBeforeSync, setLocalSession } from "./device";
import { withUnsent } from "./export-asides";
import {
  clearOldCache,
  OLD_CACHE_DB_NAME,
  oldCacheHolds,
  oldCacheUnsent,
  retireOldCache,
} from "./old-cache";
import {
  oldCacheExists,
  oldCacheMayExist,
  withOldCache,
} from "./old-cache-file";
import { oldStoreInUse, releaseOldStore } from "./old-store-release";
import { secureStore } from "./secure";

const oldCache: OldCachePort = {
  unsent: async () => (oldCacheMayExist() ? withOldCache(oldCacheUnsent) : 0),
  clear: async () => {
    // The Phase 6 store a migration opened in memory goes first: it would
    // write its rows back, or send its queue, after the file is emptied.
    await releaseOldStore(async () => {
      if (oldCacheMayExist()) await withOldCache(clearOldCache);
    });
  },
};

const migration = createMigrationProgress(secureStore);

/** How long a sign-out waits for the relay to say whose a saved rotation is. */
const ROTATION_CHECK_MS = 5_000;

/** The old cache's fate at this launch (`kept` until the migration is past it). */
export const oldCacheRetired = retireOldCache({
  exists: async () => oldCacheExists(),
  migration: async () => {
    const saved = await migration.load();
    return saved === "done" ? "done" : saved === null ? null : "begun";
  },
  holds: () => withOldCache(oldCacheHolds),
  unsent: () => withOldCache(oldCacheUnsent),
  remove: async () => {
    if (oldStoreInUse()) throw new Error("old cache in use");
    await releaseOldStore(() => deleteDatabaseAsync(OLD_CACHE_DB_NAME));
  },
}).then((fate) => {
  if (fate === "removed") console.log("POCKET_OLD_CACHE removed");
  return fate;
});

const session = { getToken: getSessionToken, onUnauthorized };

/**
 * The sign-out's _Exporter mes données_ (local-only, LO2): the budget with
 * the unsent changes it counts, a stopped copy's set aside included
 * (`withUnsent`). True once saved; false when the picker is cancelled.
 */
async function exportPlainWithUnsent(): Promise<boolean> {
  const c = localController();
  const phase = c.getPhase();
  if (phase.phase !== "ready") throw new Error("export: no store open");
  const records = RECORD_KINDS.flatMap(
    (kind) => phase.store.state.records(kind) as LocalRecord[],
  );
  const prepared = prepareLocalExport(
    onlyRecords(withUnsent(records, await c.unsentRecords())),
    "json",
    deviceToday(),
    new Date().toISOString(),
  );
  const folder = await pickExportFolder();
  if (folder === null) return false;
  await saveExport(prepared, folder);
  return true;
}

bindLocalData(
  localDataPortOf(
    localController,
    oldCache,
    {
      exportPlain: exportPlainWithUnsent,
      // True once saved; false when the picker is cancelled; `NeedWordsError`
      // when the 12 words come first.
      saveBackup: async () => (await saveBackup()) === "saved",
      unnotedWords,
      wordsWait,
      finishWords,
      otherDevices,
      onMoved: (listener) => {
        const stops = [
          localController().subscribe(listener),
          watchWords(listener),
        ];
        return () => {
          for (const stop of stops) stop();
        };
      },
    },
    {
      prepare: async () => {
        // A keystore that gives nothing back doesn't hold the sign-out: a
        // saved change of key it hides stays where it is.
        const key = await currentKey().catch(() => null);
        const settle = await rotationAtSignOut({
          provider,
          api: keysApi,
          rotations: createRotationStore(secureStore),
          held: heldKey,
          timeoutMs: ROTATION_CHECK_MS,
        }).catch(() => async () => {});
        return async () => {
          await settle();
          if (key) await forgetUpload(key.pocketId);
        };
      },
      forget: async () => {
        const results = await Promise.allSettled([
          createPhraseVault(secureStore).forget(),
          createPendingWords(secureStore).clear(),
          createMigrationProgress(secureStore).clear(),
          keptDraft.forget(),
          runBudgetRemoved(),
        ]);
        const failed = results.find((r) => r.status === "rejected");
        if (failed) throw failed.reason;
      },
    },
    () => forgetDeviceKey(secureStore),
  ),
);
setLocalSession(session);
setBeforeSync(() => ensureClaimed());

let last: SessionState["status"] = auth.getState().status;
auth.subscribe((state) => {
  // Signed in again after an expiry or a sign-out: the outbox goes.
  if (state.status === "signedIn" && last !== "signedIn") {
    setLocalSession(session);
  }
  last = state.status;
});
