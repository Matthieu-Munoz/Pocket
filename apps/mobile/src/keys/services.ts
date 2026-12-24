// The keys' work on this phone, wired to the real modules: the relay with the
// session's token, SecureStore, the local store's controller and this
// phone's crypto. The screens call these; the logic lives in the shared
// `keys` module and in `first-run.ts` (tested there).
import {
  type ApiClient,
  answerPairing,
  type CarriedRows,
  createApiClient,
  type Id,
  keyIsStale,
  type LocalRecord,
  type LocalStore,
  type MigrationHero,
  type MigrationResult,
  type MigrationStep,
  migrateFromLegacy,
  newDataKey,
  type OpenPairing,
  type PairingPoll,
  pollPairing,
  RECORD_KINDS,
  type RotationState,
  rosterFrom,
  rotateKey,
  settingsResponseOf,
  startRotation,
} from "@pocket/shared";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { cryptoProvider } from "@/crypto/provider";
import { API_URL, apiFetch } from "@/data/api";
import { getSessionToken } from "@/data/auth";
import { dataStore } from "@/data/device";
import {
  refreshLocal,
  startLocalWithKey,
  switchLocalKey,
} from "@/data/local-store";
import { SYNC_STOPPED_PREF } from "@/data/local-store/controller";
import { localController } from "@/data/local-store/device";
import { createKeyStore } from "@/data/local-store/key-store";
import { oldCacheHolds, oldCacheUnsent } from "@/data/local-store/old-cache";
import {
  oldCacheExists,
  oldCacheMayExist,
  withOldCache,
} from "@/data/local-store/old-cache-file";
import {
  oldStoreGuard,
  releaseOldStore,
} from "@/data/local-store/old-store-release";
import { deviceToday } from "@/data/today";
import { printPage } from "../../modules/pocket-print";
import type { ApprovalFacts } from "./approval";
import { type FirstRunChoice, firstRunRoute, startPocket } from "./first-run";
import { heldKeyOf, takeHandover } from "./handover";
import { keyFromWords, openThisPhonePairing } from "./join";
import { keyWork } from "./key-work";
import { printKit } from "./kit";
import {
  fetchLegacyExport,
  makeMigrationKey,
  openMigrationStore,
  PocketHasKeyError,
} from "./migration-key";
import {
  createMigrationProgress,
  migrationStateOf,
} from "./migration-progress";
import { createPhraseVault } from "./phrase-vault";
import { rotateUnlessRefused } from "./rotation-refused";
import { createRotationStore } from "./rotation-store";
import { createDeviceKeyVault, ensurePhoneDevice } from "./this-device";
import {
  changeWords,
  createPendingWords,
  forgetWordsChangedElsewhere,
  uploadPendingWords,
  type WordsChangeDeps,
  WordsChangedElsewhereError,
} from "./words-change";

export const provider = cryptoProvider();
export { keyWork };

/** The relay with this session's token (the client in `@/data/api` has none), with its 30 s limit. */
export const keysApi: ApiClient = createApiClient({
  baseUrl: API_URL,
  fetch: apiFetch,
  getToken: getSessionToken,
});

export const phraseVault = createPhraseVault(SecureStore);
const deviceKeys = createDeviceKeyVault(SecureStore);

/** _Pixel 8_: the model, as Android names it. */
export const phoneLabel = (): string => Device.modelName ?? "Android";

/**
 * The data key this phone holds, or null: read from SecureStore at each call.
 * A key store answers later reads from memory, and the local store's
 * controller keeps the key through its own: one kept here from before the
 * first run (null) would stay null after it, and the 12 words, the pairing
 * approval and the rotation would find no key.
 */
export const currentKey = () => createKeyStore(SecureStore).read();

/**
 * Where `/first-run` goes for this phone's Pocket (`first-run.ts`). A phone
 * that already made its key is finishing its own first run (its envelope
 * not sent yet): `startPocket` decides, from the envelope itself.
 */
export async function phoneFirstRunRoute() {
  if (await currentKey()) return "newPocket" as const;
  return firstRunRoute({
    provider,
    api: keysApi,
    label: phoneLabel(),
    deviceKeys,
  });
}

/** _Continuer_ on _Où garder ton budget ?_. */
export function startFirstRun(choice: FirstRunChoice) {
  const controller = localController();
  return startPocket({
    provider,
    api: keysApi,
    label: phoneLabel(),
    deviceKeys,
    vault: phraseVault,
    currentKey,
    startWithKey: (entry) => startLocalWithKey(entry),
    setSyncMode: (mode) => controller.setSyncMode(mode),
    firstEnvelope: (pocketId, state) =>
      controller.setFirstEnvelope(pocketId, state),
    choice,
  });
}

/** The phone being added (registered first): its code, with the pair it keeps, shown as a QR. */
export const openPhonePairing = (): Promise<OpenPairing> =>
  openThisPhonePairing({
    api: keysApi,
    origin: API_URL,
    provider,
    label: phoneLabel(),
    deviceKeys,
  });

export const pollPhonePairing = (pairing: OpenPairing): Promise<PairingPoll> =>
  pollPairing(provider, keysApi, pairing);

/** Every record of an open store, tombstones included. */
const recordsOf = (store: LocalStore): LocalRecord[] =>
  RECORD_KINDS.flatMap((kind) => store.state.records(kind)) as LocalRecord[];

/** The open store's records, or null when it isn't open. */
function openRecords(): LocalRecord[] | null {
  const phase = localController().getPhase();
  return phase.phase === "ready" ? recordsOf(phase.store) : null;
}

/** Everything the open store carries to a new key, or null when it isn't open. */
async function openCarried(): Promise<CarriedRows | null> {
  const phase = localController().getPhase();
  return phase.phase === "ready" ? phase.store.carried() : null;
}

/**
 * The store moved to the new key (everything it held is on the relay): a
 * stopped copy's unsent changes stay, sealed again under the new key
 * (Phase 7 ledger Y1a). Not the sign-out's wipe, which removes them.
 */
async function switchStore(entry: {
  pocketId: Id;
  deviceId: Id;
  dataKey: Uint8Array;
  epoch: number;
}): Promise<void> {
  await switchLocalKey(entry);
}

/**
 * The key came (a code or the 12 words): the store opens with it. A store
 * open under an older epoch (another device rotated the key) first sends
 * everything it holds under the new key, its unsent changes included; words
 * kept here that don't open the Pocket's envelope are forgotten
 * (`handover.ts`). A stopped copy (the store's mark, or this device's
 * `stoppedAt` in `GET me`) goes aside instead, never pushed. Runs as key
 * work: the launch hook waits.
 */
export function startWithHandover(handover: {
  dataKey: Uint8Array;
  epoch: number;
}): Promise<void> {
  // Read with `GET me` (`device`, first): the server stopped this device.
  let stoppedThere = false;
  return takeHandover(
    {
      provider,
      api: keysApi,
      work: keyWork,
      device: async () => {
        const { me, deviceId } = await ensurePhoneDevice({
          api: keysApi,
          provider,
          label: phoneLabel(),
          deviceKeys,
        });
        stoppedThere = me.devices.some(
          (d) => d.id === deviceId && d.stoppedAt != null,
        );
        return { pocketId: me.pocket.id as Id, deviceId };
      },
      currentKey,
      openRecords,
      carried: openCarried,
      copyStopped: async () =>
        stoppedThere ||
        (await localController().pocketPref(SYNC_STOPPED_PREF)) !== null,
      setAside: async (entry) => {
        await localController().setAside(entry);
      },
      firstEnvelopeRefused: () =>
        localController().firstEnvelope() === "refused",
      vault: phraseVault,
      switchStore,
      startWithKey: async (entry) => {
        await startLocalWithKey(entry);
      },
    },
    handover,
  );
}

/** Whether this phone's key is of an older epoch than the Pocket's (it pairs again). */
export async function phoneKeyIsStale(): Promise<boolean> {
  const kept = await currentKey();
  if (!kept) return false;
  const me = await keysApi.me();
  return keyIsStale({
    keptEpoch: kept.epoch,
    serverEpoch: me.pocket.keyEpoch,
    pending: me.pocket.pendingKeyEpoch,
  });
}

/** _J’ai mes 12 mots_ (registered first): the envelope opened with them (WrongWordsError, PhraseError). */
export async function unlockWithWords(words: string[]): Promise<void> {
  const key = await keyFromWords(
    { api: keysApi, provider, label: phoneLabel(), deviceKeys },
    words,
  );
  await startWithHandover(key);
}

/** _Ajouter_ on the scanned code: the key, sealed with the code's secret. */
export async function approveCode(qr: string): Promise<void> {
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  const me = await keysApi.me();
  await answerPairing(provider, keysApi, qr, {
    dataKey: key.dataKey,
    epoch: key.epoch,
    roster: rosterFrom(me.devices),
  });
}

/** Whether setup is finished on this phone, as far as its store says. */
async function setupDone(): Promise<boolean> {
  const controller = localController();
  const now = controller.getPhase().phase;
  // A store that settled on not opening is left alone (phone-data.ts).
  if (now !== "opening" && now !== "ready") return true;
  const phase = await controller.open();
  if (phase.phase !== "ready") return true;
  return settingsResponseOf(phase.store.state).settings.setupDoneAt !== null;
}

/** What this phone knows when a pairing code comes (`approval.ts`). Nothing is sent: `GET me` only. */
export async function approvalFacts(): Promise<ApprovalFacts> {
  const signedIn = (await getSessionToken()) !== null;
  const key = await currentKey();
  // A first envelope refused: the Pocket's key is another device's.
  const usable = key && localController().firstEnvelope() !== "refused";
  const keyEpoch = usable ? key.epoch : null;
  if (!signedIn || keyEpoch === null) {
    return { signedIn, keyEpoch, setupDone: true, me: null };
  }
  const done = await setupDone();
  return {
    signedIn,
    keyEpoch,
    setupDone: done,
    me: done ? await keysApi.me().catch((error: unknown) => error) : null,
  };
}

export const rotations = createRotationStore(SecureStore);

/**
 * _Il a été perdu ou volé_ (devices.md § Key rotation): every record sealed
 * again with a new key (again for what changes meanwhile), the envelope
 * with the words this phone holds or new ones (kept first), then this
 * phone's store opened with the new key (its rows come back from the
 * relay). Resumes a saved rotation, at launch too: from its commit on,
 * with the store already gone. Run once the outbox is empty.
 */
let rotating: Promise<{ newWords: string[] | null }> | null = null;
const rotationListeners = new Set<(fraction: number) => void>();

/** One rotation at a time (the launch and Appareils may both resume it): a second call follows the first. */
export function rotateFromPhone(
  onProgress: (fraction: number) => void,
  /** Resume only (the launch): nothing saved, nothing starts. */
  options: { resume?: boolean } = {},
): Promise<{ newWords: string[] | null }> {
  rotationListeners.add(onProgress);
  rotating ??= keyWork
    .run(() =>
      runRotation((f) => {
        for (const listener of rotationListeners) listener(f);
      }, options),
    )
    .finally(() => {
      rotating = null;
      rotationListeners.clear();
    });
  return rotating;
}

async function runRotation(
  onProgress: (fraction: number) => void,
  options: { resume?: boolean },
): Promise<{ newWords: string[] | null }> {
  const controller = localController();
  const saved = await rotations.read();
  // A resume that finds nothing saved (the rotation ended meanwhile) never
  // starts a new one.
  if (!saved && options.resume) return { newWords: null };
  const key = await currentKey();
  let pocketId: Id;
  let deviceId: Id;
  if (key) {
    ({ pocketId, deviceId } = key);
  } else {
    // Resumed at the switch, the store and its key already gone.
    const me = await keysApi.me();
    if (!saved || me.deviceId === null) {
      throw new Error("keys: no key on this phone");
    }
    pocketId = me.pocket.id as Id;
    deviceId = me.deviceId;
  }
  if (!saved && controller.getPhase().phase !== "ready") {
    throw new Error("keys: the store is not open");
  }
  const from: RotationState =
    saved ?? startRotation(provider, { pocketId, epoch: key?.epoch ?? 1 });
  // Its envelope refused: another device holds the new key; this phone
  // pairs (`RotationRefusedError`), the saved rotation gone.
  return rotateUnlessRefused(
    () =>
      rotateKey(
        {
          provider,
          api: keysApi,
          pocketId,
          records: openRecords,
          carried: openCarried,
          held: async () => heldKeyOf(provider, await currentKey(), pocketId),
          catchUp: () => refreshLocal(),
          save: (state) => rotations.save(state),
          words: async () => (await phraseVault.read(pocketId))?.words ?? null,
          keepWords: (words) => phraseVault.keep(pocketId, words),
          switchKey: (next) => switchStore({ pocketId, deviceId, ...next }),
          onProgress,
        },
        from,
      ),
    () => rotations.save(null),
  );
}

export const migrationProgress = createMigrationProgress(SecureStore);

/**
 * The owner's migration at launch: `begun` (saved, not done), `due` (this
 * phone holds the Phase 6 data or its queue), else `no`. Read from
 * `pocket.db` on its own connection, only when the file is there: never
 * through the Phase 6 store, which would create the file and fill it from
 * the legacy server (`migrationStateOf`).
 */
export function migrationState(): Promise<"begun" | "due" | "no"> {
  return migrationStateOf(migrationProgress, {
    exists: async () => oldCacheExists(),
    holds: () => withOldCache(oldCacheHolds),
  });
}

/**
 * The local store open, under this phone's key: made now if it has none,
 * only for a Pocket that has no key yet (`PocketHasKeyError` otherwise: this
 * phone pairs), this phone registered first (`openMigrationStore`).
 */
function openForMigration(): Promise<LocalStore> {
  const controller = localController();
  return openMigrationStore<LocalStore>({
    open: () => controller.open(),
    api: keysApi,
    ensureDevice: () =>
      ensurePhoneDevice({
        api: keysApi,
        provider,
        label: phoneLabel(),
        deviceKeys,
      }),
    newDataKey: () => newDataKey(provider),
    start: async (entry) => {
      // The import's records wait for the Pocket's envelope (`makeKey`).
      await controller.setFirstEnvelope(entry.pocketId, "pending");
      return startLocalWithKey(entry);
    },
  });
}

/**
 * _Pocket passe en mode chiffré_ (sign-in.md § The owner's migration): the
 * shared state machine over this phone's pieces. The Phase 6 queue goes
 * through the legacy sync, the export comes into the local store, the
 * figures are checked against the legacy server's; then the 12 words and
 * their envelope (kept first), then every record to the relay.
 */
/**
 * The export refused (403): this account isn't the legacy data's owner, so
 * the Phase 6 data on this phone isn't its to migrate. Marked done on this
 * phone (the legacy tables stay on the server for the owner's phone); the
 * first run follows.
 */
export async function skipOwnerMigration(): Promise<void> {
  await migrationProgress.save("done");
}

export function runOwnerMigration(handlers: {
  onStep(step: MigrationStep): void;
  onChecked(hero: MigrationHero): void;
}): Promise<MigrationResult> {
  const controller = localController();
  const checkLegacy = oldStoreGuard();
  return migrateFromLegacy({
    today: () => deviceToday(),
    progress: migrationProgress,
    flushQueue: async () => {
      checkLegacy();
      // No file, no queue: the Phase 6 store would create it.
      if (!oldCacheMayExist()) return;
      const legacy = dataStore();
      await legacy.start();
      checkLegacy();
      await legacy.syncNow();
      checkLegacy();
      const status = legacy.getStatus();
      // The sync status can omit an unreadable count when its query
      // fails. Confirm the saved queue too before advancing progress.
      const blocked =
        status.queued > 0 ||
        status.failed > 0 ||
        status.storageTrouble ||
        status.unreadable ||
        (await withOldCache(oldCacheUnsent).catch(() => 1)) !== 0;
      checkLegacy();
      if (blocked) {
        try {
          // A non-owner can still skip. Only this endpoint's 403 says so.
          // An owner's export must not be imported with unsent changes.
          await fetchLegacyExport(keysApi);
          throw new Error("migration: the Phase 6 queue isn't sent yet");
        } finally {
          // Drop the failed connection so a retry opens the file afresh.
          checkLegacy();
          await releaseOldStore();
        }
      }
    },
    fetchExport: () => fetchLegacyExport(keysApi),
    store: openForMigration,
    legacy: {
      summary: (month) => keysApi.monthSummary({ params: { month } }),
      accounts: async () => [
        ...(await keysApi.accountsList({ query: {} })).accounts,
        ...(await keysApi.accountsList({ query: { archived: "true" } }))
          .accounts,
      ],
      pots: async () => [
        ...(await keysApi.potsList({ query: {} })).pots,
        ...(await keysApi.potsList({ query: { archived: "true" } })).pots,
      ],
    },
    discardImport: () => controller.wipe(),
    makeKey: async () => {
      const key = await currentKey();
      if (!key) throw new Error("migration: no key");
      try {
        await makeMigrationKey({
          provider,
          api: keysApi,
          key,
          vault: phraseVault,
        });
        await controller.setFirstEnvelope(key.pocketId, null);
      } catch (error) {
        // Another device made the Pocket's key meanwhile: the import under
        // this phone's own key goes (the Phase 6 data stays as it was).
        if (error instanceof PocketHasKeyError) await controller.wipe();
        throw error;
      }
    },
    upload: async () => {
      await refreshLocal();
      if (controller.getSyncStatus().outbox > 0) {
        throw new Error("migration: records still to send");
      }
    },
    onStep: handlers.onStep,
    onChecked: handlers.onChecked,
  });
}

/** _Imprimer le kit de récupération_ (`kit.ts`): Android's print dialog on A4, then the words noted. */
export async function printRecoveryKit(): Promise<void> {
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  await printKit({
    words: async () => (await phraseVault.read(key.pocketId))?.words ?? null,
    email: async () => (await keysApi.me()).user.email,
    today: () => deviceToday(),
    print: printPage,
    markNoted: () => phraseVault.markNoted(key.pocketId),
  });
}

const wordsDeps = (): WordsChangeDeps => ({
  provider,
  api: keysApi,
  key: currentKey,
  vault: phraseVault,
  pending: createPendingWords(SecureStore),
});

/** A refusal found by a retry no screen asked for (the launch): said once, in Réglages. */
let wordsNotice = false;

/**
 * _Changer mes mots de récupération_ (`words-change.ts`): the new words,
 * once their envelope is on the relay. Refused: `WordsChangedElsewhereError`,
 * the previous words back.
 */
export const changePhoneWords = (): Promise<string[]> =>
  changeWords(wordsDeps());

const keptWordsListeners = new Set<() => void>();

/**
 * Told when `resumePhoneWords` forgot the kept words (changed on another
 * device): the screens reading them (`useKeptPhrase`) read them again.
 */
export function subscribeKeptWords(listener: () => void): () => void {
  keptWordsListeners.add(listener);
  return () => {
    keptWordsListeners.delete(listener);
  };
}

/**
 * A change whose upload didn't land, sent again (with its tag), then the
 * kept words checked against the Pocket's envelope and forgotten when they
 * no longer open it (changed on another device, Y5): at launch, when
 * Réglages shows and when the app comes back. Never rejects; a refusal
 * (the previous words put back) is kept for `takeWordsNotice`.
 */
export async function resumePhoneWords(): Promise<void> {
  const deps = wordsDeps();
  try {
    await uploadPendingWords(deps);
  } catch (error) {
    if (error instanceof WordsChangedElsewhereError) wordsNotice = true;
    // Offline (still pending): nothing to check against.
    else return;
  }
  try {
    if (await forgetWordsChangedElsewhere(deps)) {
      for (const listener of keptWordsListeners) listener();
    }
  } catch {
    // Offline: checked again at the next return.
  }
}

/** Whether a retry was refused since last asked (_Tes mots de récupération viennent de changer…_). */
export function takeWordsNotice(): boolean {
  const notice = wordsNotice;
  wordsNotice = false;
  return notice;
}
