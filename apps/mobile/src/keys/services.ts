// The keys' work on this phone, wired to the real modules: the relay with the
// session's token, SecureStore, the local store's controller and this
// phone's crypto. The screens call these; the logic lives in the shared
// `keys` module and in `first-run.ts` (tested there).

import {
  type ApiClient,
  ApiError,
  answerPairing,
  type CarriedRows,
  createApiClient,
  type Id,
  keyProofOf,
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
  WrongWordsError,
} from "@pocket/shared";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { cryptoProvider } from "@/crypto/provider";
import { API_URL, apiFetch } from "@/data/api";
import { getSessionToken } from "@/data/auth";
import { dataStore } from "@/data/device";
import { refreshLocal } from "@/data/local-store";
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
import { secureStore } from "@/data/local-store/secure";
import { deviceToday } from "@/data/today";
import { sessionStore } from "@/ui/session-store";
import { printPage } from "../../modules/pocket-print";
import {
  type ApprovalFacts,
  approvalState,
  NotApprovableError,
} from "./approval";
import { createClaim } from "./claim";
import {
  newWordsNote,
  ServerBehindError,
  WORDS_NOT_TAKEN,
  WORDS_REPLACED,
  waitingNote,
} from "./error-note";
import { type FirstRunChoice, firstRunRoute, startPocket } from "./first-run";
import {
  heldKeyOf,
  keyReadsPocket,
  opensSameKey,
  takeHandover,
} from "./handover";
import { keyFromWords, openThisPhonePairing } from "./join";
import { joinedWithWords } from "./joined";
import { type KeyJob, startKeyJob } from "./key-job";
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
import { createPhraseVault, type PhraseVault } from "./phrase-vault";
import { RotationRefusedError, rotateUnlessRefused } from "./rotation-refused";
import {
  committing,
  createRotationStore,
  type SavedRotation,
} from "./rotation-store";
import {
  changeWords,
  checkWaitingWords,
  doubtLostWords,
  keptWait,
  mayHoldKey,
  noteShownWords,
  onlyNoted,
  type ShownWords,
  shownWords,
  type WordsPending,
  WordsToNoteError,
  waitingWords,
  withWords,
} from "./rotation-words";
import { settleSavedRotation } from "./saved-rotation";
import { createDeviceKeyVault, ensurePhoneDevice } from "./this-device";
import {
  checkKeptWords,
  createPendingWords,
  noteWordsChange,
  resumeWordsChange,
  startWordsChange,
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
  getIdentity: () => localController().identity(),
});

/**
 * The same, naming no Pocket: only to learn which one the session is for and
 * to register this phone, before the store's own id can be compared.
 */
const accountApi: ApiClient = createApiClient({
  baseUrl: API_URL,
  fetch: apiFetch,
  getToken: getSessionToken,
});

/** A piece of key work, stopped by a sign-out (`key-job.ts`). */
export const newKeyJob = (): KeyJob =>
  startKeyJob(localController(), keysApi, secureStore);

/** The words kept here; a write begun before a sign-out never lands after it. */
export const phraseVault: PhraseVault = {
  read: (pocketId) => createPhraseVault(secureStore).read(pocketId),
  keep: async (...args) => createPhraseVault(newKeyJob().secure).keep(...args),
  markNoted: async (pocketId) =>
    createPhraseVault(newKeyJob().secure).markNoted(pocketId),
  doubt: async (...args) =>
    createPhraseVault(newKeyJob().secure).doubt(...args),
  forget: async () => createPhraseVault(newKeyJob().secure).forget(),
};

/**
 * This phone as the session's device, registered if it has none yet (a first
 * sign-in, or signed in again): from then on the store's calls name it.
 */
export async function phoneDevice(job: KeyJob = newKeyJob()) {
  const found = await ensurePhoneDevice({
    api: accountApi,
    provider,
    label: phoneLabel(),
    deviceKeys: createDeviceKeyVault(job.secure),
  });
  job.check();
  const key = await currentKey();
  if (key?.pocketId === found.me.pocket.id)
    await localController().setDevice(found.deviceId, job.at);
  return found;
}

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
  await localController().whenKeysOpen();
  if (await currentKey()) return "newPocket" as const;
  const job = newKeyJob();
  return firstRunRoute({
    provider,
    api: job.api,
    label: phoneLabel(),
    deviceKeys: createDeviceKeyVault(job.secure),
  });
}

/** _Continuer_ on _Où garder ton budget ?_. */
export function startFirstRun(choice: FirstRunChoice) {
  const controller = localController();
  const job = newKeyJob();
  return startPocket({
    provider,
    api: job.api,
    label: phoneLabel(),
    deviceKeys: createDeviceKeyVault(job.secure),
    vault: createPhraseVault(job.secure),
    currentKey,
    startWithKey: (entry) => controller.startWithKey(entry, undefined, job.at),
    setSyncMode: (mode) => {
      job.check();
      return controller.setSyncMode(mode);
    },
    adoptEpoch: (epoch) => controller.adoptEpoch(epoch, job.at),
    firstEnvelope: (pocketId, state) =>
      controller.setFirstEnvelope(pocketId, state, job.at),
    choice,
  });
}

/** The phone being added (registered first): its code, with the pair it keeps, shown as a QR. */
export async function openPhonePairing(): Promise<OpenPairing> {
  await localController().whenKeysOpen();
  const job = newKeyJob();
  await phoneDevice(job);
  return openThisPhonePairing({
    api: job.api,
    origin: API_URL,
    provider,
    label: phoneLabel(),
    deviceKeys: createDeviceKeyVault(job.secure),
  });
}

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

/** The open store holds nothing yet: a phone that joined, before its first pull landed. */
export function newCopyHere(): boolean {
  const c = localController();
  const phase = c.getPhase();
  return (
    phase.phase === "ready" &&
    phase.store.meta.lastPulledAt === null &&
    phase.store.quarantineCount === 0 &&
    c.getSyncStatus().outbox === 0 &&
    recordsOf(phase.store).length === 0
  );
}

/** `POST devices/key` with the key kept here (claim.ts): each sync's first step, and every choice about where the budget lives. */
export const ensureClaimed = createClaim({
  provider,
  api: keysApi,
  key: currentKey,
  device: () => phoneDevice(),
  unsettled: () => localController().firstEnvelope() !== null,
  newCopy: () => newCopyHere(),
  setRepairsAllowed: (key, allowed) =>
    localController().setRepairsAllowed(key, allowed),
  now: () => performance.now(),
});

/** The kept key as the relay knows it, with its Pocket. */
export async function heldKey() {
  const key = await currentKey();
  if (!key) return null;
  const held = await heldKeyOf(provider, key, key.pocketId);
  return held && { pocketId: key.pocketId, key: held };
}

/**
 * The key came (a code or the 12 words): the store opens with it. A store
 * open under an older epoch (another device rotated the key) first sends
 * everything it holds under the new key, its unsent changes included; words
 * kept here that don't open the Pocket's envelope are marked as to check, or
 * go when `opened`, just typed, are the ones that do (`handover.ts`). A
 * stopped copy (the store's mark, or this device's `stoppedAt` in `GET me`)
 * goes aside instead, never pushed; the relay is asked to let the phone back
 * in before anything is read. Runs as key work: the launch hook waits.
 */
export async function startWithHandover(
  handover: { dataKey: Uint8Array; epoch: number },
  opened: readonly string[] | null = null,
  job: KeyJob = newKeyJob(),
): Promise<void> {
  const controller = localController();
  await keyWork.run(async () => {
    // A rotation left from before is settled first, by the key it can still
    // be told by. Offline, it stays where it is.
    await settleRotation().catch(() => {});
    await takeHandover(
      {
        provider,
        api: job.api,
        work: keyWork,
        check: job.check,
        opened,
        reads: (key) => keyReadsPocket(provider, job.api, key),
        keptUnread: (entry) => controller.keptUnread(entry),
        device: async () => {
          const { me, deviceId } = await phoneDevice(job);
          return {
            pocketId: me.pocket.id as Id,
            deviceId,
            stopped: me.devices.some(
              (d) => d.id === deviceId && d.stoppedAt != null,
            ),
          };
        },
        comeBack: async (key) => {
          // The copy here first: let back in, the phone never sends it.
          if (openRecords() !== null) {
            if ((await controller.pocketPref(SYNC_STOPPED_PREF)) === null)
              await controller.setPocketPref(SYNC_STOPPED_PREF, "1");
            await controller.setSyncMode("local");
            job.check();
          }
          await job.api.devicesKey({
            body: {
              epoch: key.epoch,
              proof: await keyProofOf(provider, key.dataKey),
              restart: true,
            },
          });
        },
        currentKey,
        openRecords,
        carried: openCarried,
        copyStopped: async () =>
          (await controller.pocketPref(SYNC_STOPPED_PREF)) !== null,
        setAside: async (entry) => {
          await controller.setAside(entry, job.at);
        },
        firstEnvelopeRefused: () => controller.firstEnvelope() === "refused",
        vault: createPhraseVault(job.secure),
        switchStore: async (entry, seed) => {
          await controller.switchKey(entry, seed, job.at);
        },
        startWithKey: async (entry) => {
          await controller.startWithKey(entry, undefined, job.at);
        },
      },
      handover,
    );
    // Offline: the next sync asks again before anything else.
    await ensureClaimed({ again: true }).catch(() => {});
  });
  void refreshLocal().catch(() => {});
}

/**
 * Whether the Pocket has gone to another key than this phone's (it pairs
 * again): an epoch further on, or another key at the same one. A server
 * behind this phone's epoch is no reason to: `serverIsBehind` says so.
 */
export async function phoneKeyIsStale(): Promise<boolean> {
  const kept = await currentKey();
  if (!kept) {
    behind.set(false);
    return false;
  }
  // Asked now: an answer kept from before says nothing of a change since.
  if ((await ensureClaimed({ again: true })) !== "other") {
    behind.set(false);
    return false;
  }
  const saved = await settleRotation();
  const me = await keysApi.me();
  // This phone's own key change, its commit through: it goes on with its key.
  if (saved && committing(saved.step) && me.pocket.keyEpoch >= saved.epoch)
    return false;
  behind.set(me.pocket.keyEpoch < kept.epoch);
  // Sync off, or this copy left out of it: the mode's own screens say so.
  if (
    me.pocket.syncMode === "local" ||
    (await localController().syncMode()) === "local"
  )
    return false;
  return me.pocket.keyEpoch >= kept.epoch;
}

/**
 * `phoneKeyIsStale` for a phone left open: one `GET me` while the Pocket is
 * at this phone's epoch, none with its sync off.
 */
export async function keyMoved(): Promise<boolean> {
  const kept = await currentKey();
  if (!kept || (await localController().syncMode()) === "local") return false;
  const { pocket } = await keysApi.me();
  if (pocket.id !== kept.pocketId || pocket.keyEpoch === kept.epoch)
    return false;
  return phoneKeyIsStale();
}

/** The server went back to before this phone's key: nothing is sent or changed until it catches up (`syncNotice`). */
export const behind = sessionStore(false);

/** _J’ai mes 12 mots_ (registered first): the envelope opened with them (WrongWordsError, PhraseError). */
export async function unlockWithWords(words: string[]): Promise<void> {
  const job = newKeyJob();
  await phoneDevice(job);
  const key = await keyFromWords(
    {
      api: job.api,
      provider,
      label: phoneLabel(),
      deviceKeys: createDeviceKeyVault(job.secure),
    },
    words,
  );
  await startWithHandover(key, words, job);
  joinedWithWords();
}

/**
 * The Pocket's 12 words typed on a phone that has its key but not them: kept
 * as noted once they open the relay's envelope onto this very key
 * (WrongWordsError otherwise).
 */
export async function keepTypedWords(words: string[]): Promise<void> {
  const job = newKeyJob();
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  const opened = await keyFromWords(
    {
      api: job.api,
      provider,
      label: phoneLabel(),
      deviceKeys: createDeviceKeyVault(job.secure),
    },
    words,
  );
  if (!opensSameKey(opened, key)) throw new WrongWordsError();
  await createPhraseVault(job.secure).keep(key.pocketId, words, {
    noted: true,
  });
  for (const listener of keptWordsListeners) listener();
}

/** _Ajouter_ on the scanned code: the key, sealed with the code's secret. */
export async function approveCode(qr: string): Promise<void> {
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  const me = await keysApi.me();
  // Read again: the phone may have changed since the dialog opened.
  const state = approvalState(qr, { ...(await approvalFacts()), me });
  if (state.kind !== "ask") throw new NotApprovableError(state.text);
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
    return { signedIn, keyEpoch, stopped: false, setupDone: true, me: null };
  }
  const done = await setupDone();
  const controller = localController();
  return {
    signedIn,
    keyEpoch,
    stopped:
      (await controller.pocketPref(SYNC_STOPPED_PREF)) !== null ||
      (await controller.syncMode()) === "local",
    setupDone: done,
    me: done ? await keysApi.me().catch((error: unknown) => error) : null,
  };
}

export const rotations = createRotationStore(secureStore);

/**
 * The saved rotation to go on with, or null (saved-rotation.ts), before
 * pairing, the first run, the stale check or a new rotation. Rejects offline:
 * nothing changed, asked again later.
 */
export async function settleRotation(): Promise<RotationState | null> {
  const job = newKeyJob();
  const key = await currentKey();
  let lost = false;
  const saved = await settleSavedRotation({
    provider,
    api: job.api,
    rotations: createRotationStore(job.secure),
    held: heldKey,
    claim: () => ensureClaimed(),
    savedKeyShown: ensureClaimed.savedKeyShown,
    overtaken: async () => {
      if (key) lost = await doubtLostWords(wordsAt(key.pocketId, job), null);
    },
  });
  if (lost) wordsNotTaken();
  return saved;
}

/** Another device's change of key took the place of the one that made new words here. */
function wordsNotTaken(): void {
  wordsMoved();
  wordsNotice.set(WORDS_NOT_TAKEN);
}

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
/** Told at each step a change of key saves. */
const changeListeners = new Set<() => void>();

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
  const job = newKeyJob();
  const store = createRotationStore(job.secure);
  const vault = createPhraseVault(job.secure);
  const saved = await settleRotation();
  // A resume that finds nothing saved (the rotation ended meanwhile) never
  // starts a new one.
  if (!saved && options.resume) return { newWords: null };
  // This phone's key goes first, before the one a rotation makes.
  if (!saved && (await ensureClaimed()) === "other") {
    if (await phoneKeyIsStale()) throw new RotationRefusedError();
    // Behind this phone's key: a new one would take the place of the next.
    throw new ServerBehindError();
  }
  const key = await currentKey();
  let pocketId: Id;
  let deviceId: Id;
  if (key) {
    ({ pocketId, deviceId } = key);
  } else {
    // Resumed at the switch, the store and its key already gone.
    if (!saved) throw new Error("keys: no key on this phone");
    const found = await phoneDevice(job);
    pocketId = found.me.pocket.id;
    deviceId = found.deviceId;
  }
  if (!saved && controller.getPhase().phase !== "ready") {
    throw new Error("keys: the store is not open");
  }
  const at = { rotations: store, vault, pocketId };
  const waited = (await changeWords(at))?.noted === true;
  // Its words leave with it, or with their place in it (`doubtLostWords`),
  // and a key that may have been asked for is never dropped.
  const rotations = {
    save: async (state: SavedRotation | null) => {
      const lost = await doubtLostWords(at, state);
      const before = lost && state === null ? await store.read() : null;
      if (before && mayHoldKey(before)) await store.setAside(before);
      else await store.save(state);
      for (const listener of changeListeners) listener();
      if (lost && state === null) wordsNotTaken();
    },
  };
  const from: RotationState =
    saved ?? startRotation(provider, { pocketId, epoch: key?.epoch ?? 1 });
  // Its envelope refused, or another key passed it: another device holds the
  // new key; this phone pairs (`RotationRefusedError`).
  // The new key's words noted first, when it needs new ones.
  const held = async () => heldKeyOf(provider, await currentKey(), pocketId);
  const ready = await withWords(
    { provider, api: job.api, vault, rotations, held },
    from,
    pocketId,
  ).finally(wordsMoved);
  const done = await rotateUnlessRefused(
    () =>
      rotateKey(
        {
          provider,
          api: job.api,
          active: job.active,
          deviceId,
          pocketId,
          records: openRecords,
          carried: openCarried,
          held,
          catchUp: () => refreshLocal(),
          save: (state) => rotations.save(state),
          words: async () => (await vault.read(pocketId))?.words ?? null,
          keepWords: (words) => onlyNoted(vault, pocketId, words),
          switchKey: async (next, seed) => {
            await controller.switchKey(
              { pocketId, deviceId, ...next },
              seed,
              job.at,
            );
          },
          onProgress,
        },
        ready,
      ),
    async () => {
      const refused = await store.read();
      if (!refused) return;
      const lost = await doubtLostWords(at, null);
      await store.setAside(refused, { pocketId });
      if (lost) wordsNotTaken();
    },
  );
  // The new key shown at once: the relay then knows this phone holds it.
  await ensureClaimed({ again: true }).catch(() => {});
  wordsMoved();
  // /phrase, waiting for it, goes on by itself.
  if (waited && noting === 0) wordsNotice.set(WORDS_REPLACED);
  // Words of a change an earlier Pocket committed: still to show.
  const kept = await vault.read(pocketId);
  return { newWords: kept?.noted ? null : done.newWords };
}

const wordsAt = (pocketId: Id, job?: KeyJob) => ({
  rotations: createRotationStore(job?.secure ?? secureStore),
  vault: job ? createPhraseVault(job.secure) : phraseVault,
  pocketId,
});

/** Whether a saved key change waits for its new words to be noted: nothing of it goes on before. */
export async function changeWaitsForWords(): Promise<boolean> {
  const key = await currentKey();
  if (!key) return false;
  const at = wordsAt(key.pocketId);
  if ((await waitingWords(at)) === null) return false;
  // Asked once a launch: does the relay take this change? Words made for one
  // it refuses would open nothing.
  if (askedFor !== at.pocketId) {
    askedFor = at.pocketId;
    const held = async () => (await heldKey())?.key ?? null;
    await checkWaitingWords({ ...at, provider, api: keysApi, held }).catch(
      (error: unknown) => {
        if (!(error instanceof ApiError && error.code === "key_unconfirmed"))
          askedFor = null;
      },
    );
    wordsMoved();
  }
  return (await waitingWords(at)) !== null;
}
let askedFor: Id | null = null;

/**
 * The words this phone shows: an unfinished key change's, else those kept
 * (`rotation-words.ts`). `change`: the new ones _Changer mes mots_ made,
 * while they wait. `waits`: new words noted here aren't surely in place.
 */
export async function wordsShown(
  pocketId: Id,
  change = false,
): Promise<(ShownWords & { change?: true }) | null> {
  const shown = await shownWords(wordsAt(pocketId));
  if (shown?.waiting) return shown;
  const mine = await createPendingWords(secureStore).change(pocketId);
  const waits = mine?.noted ? ({ waits: "unsure" } as const) : {};
  if (mine && (change || (mine.noted && !shown)))
    return {
      words: mine.words,
      noted: mine.noted,
      waiting: true,
      change: true,
      ...waits,
    };
  return shown && { ...shown, ...waits };
}

/** _C’est noté_, or the kit of the words in use printed: the words shown are noted. */
export const noteWords = (pocketId: Id): Promise<void> =>
  noteShownWords(wordsAt(pocketId)).finally(wordsMoved);

/** /phrase waits for a key change to end: it says so itself. */
let noting = 0;

/**
 * _C’est noté_ for a key change's new words: noted, and the change goes on.
 * `landed`: they open the budget now. Else the page stays, and `note` says
 * which words count; null once another device's change took this one's place
 * (`wordsNotice` says it). It is tried again by itself meanwhile.
 */
export async function noteKeyChange(
  words: readonly string[],
): Promise<{ landed: boolean; note: string | null }> {
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  const at = wordsAt(key.pocketId);
  const joined = words.join(" ");
  noting++;
  try {
    let error: unknown = null;
    if ((await changeWords(at))?.words.join(" ") === joined) {
      await noteWords(key.pocketId);
      const goOn = () =>
        rotateFromPhone(() => {}, { resume: true }).then(
          () => null,
          (e: unknown) => e,
        );
      error = await goOn();
      // A run begun before they were noted: once more, with them.
      if (error instanceof WordsToNoteError) error = await goOn();
    }
    const now = await changeWords(at);
    if (now) return { landed: false, note: waitingNote(now.pending, error) };
    const kept = await phraseVault.read(key.pocketId);
    if (kept?.words.join(" ") === joined && !kept.doubted)
      return { landed: true, note: null };
    // This Pocket takes no other key for now: its words went with the refusal.
    const refused =
      error instanceof ApiError && error.code === "key_unconfirmed";
    return { landed: false, note: refused ? newWordsNote(error) : null };
  } finally {
    noting--;
    wordsMoved();
  }
}

/** New words noted here that aren't surely in place: a sign-out says which to keep. */
export async function wordsWait(): Promise<WordsPending | null> {
  const key = await currentKey();
  if (!key) return null;
  const change = await changeWords(wordsAt(key.pocketId));
  if (change && (change.noted || change.pending === "unsure"))
    return change.pending;
  const mine = await createPendingWords(secureStore).change(key.pocketId);
  return mine?.noted ? "unsure" : null;
}

/** A sign-out asked for: new words noted here go in place first, if they can. */
export async function finishWords(): Promise<void> {
  const key = await currentKey();
  if (!key) return;
  if ((await changeWords(wordsAt(key.pocketId)))?.noted)
    await rotateFromPhone(() => {}, { resume: true }).catch(() => {});
  if ((await createPendingWords(secureStore).change(key.pocketId))?.noted)
    await resumePhoneWords();
}

/** Whether another device of the Pocket holds the budget, as `GET me` lists them now. */
export async function otherDevices(): Promise<boolean> {
  const me = await keysApi.me();
  return me.devices.some(
    (d) => d.id !== me.deviceId && !d.revokedAt && !d.stoppedAt,
  );
}

/**
 * Whether signing out would lose words nobody noted: the Pocket's, on a
 * phone that syncs. Not a waiting change's, which open nothing yet
 * (`wordsWait` once noted).
 */
export async function unnotedWords(): Promise<boolean> {
  const key = await currentKey();
  const kept = key && (await phraseVault.read(key.pocketId));
  return !!kept && !kept.noted && !kept.doubted;
}

export const migrationProgress = createMigrationProgress(secureStore);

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
  const job = newKeyJob();
  return openMigrationStore<LocalStore>({
    open: () => controller.open(),
    api: job.api,
    ensureDevice: () => phoneDevice(job),
    newDataKey: () => newDataKey(provider),
    start: async (entry) => {
      // The import's records wait for the Pocket's envelope (`makeKey`).
      await controller.setFirstEnvelope(entry.pocketId, "pending", job.at);
      return controller.startWithKey(entry, undefined, job.at);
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
  // Wiping its own import begins another generation: each step has its job.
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
    // The import only: what was set aside before it was never sent.
    discardImport: () => controller.wipe({ keepAsides: true }),
    makeKey: async () => {
      const job = newKeyJob();
      const key = await currentKey();
      if (!key) throw new Error("migration: no key");
      try {
        await makeMigrationKey({
          provider,
          api: job.api,
          key,
          vault: createPhraseVault(job.secure),
        });
        await controller.setFirstEnvelope(key.pocketId, null, job.at);
      } catch (error) {
        // Another device made the Pocket's key meanwhile: the import under
        // this phone's own key goes (the Phase 6 data stays as it was).
        if (error instanceof PocketHasKeyError)
          await controller.wipe({ keepAsides: true });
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

/** _Imprimer le kit de récupération_ (`kit.ts`): Android's print dialog on A4, then the words in use noted; new ones that replace them wait for _C’est noté_. */
export async function printRecoveryKit(change = false): Promise<void> {
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  const shown = await wordsShown(key.pocketId, change);
  await printKit({
    words: async () => shown?.words ?? null,
    email: async () => (await keysApi.me()).user.email,
    today: () => deviceToday(),
    print: printPage,
    markNoted: shown?.waiting ? null : () => noteWords(key.pocketId),
  });
}

const wordsDeps = (): WordsChangeDeps => {
  const job = newKeyJob();
  return {
    provider,
    api: job.api,
    key: currentKey,
    vault: createPhraseVault(job.secure),
    pending: createPendingWords(job.secure),
    keptWait: async () => {
      const held = await currentKey();
      return held !== null && keptWait(wordsAt(held.pocketId));
    },
  };
};

// One at a time: a try settled by Réglages while the page sends its own
// would take that one's answer for its own.
let wordsTurn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = wordsTurn.then(work, work);
  wordsTurn = run.catch(() => {});
  return run;
}

/** What a try no screen asked for found (the launch): said once, over whatever shows. */
export const wordsNotice = sessionStore<string | null>(null);

/**
 * _Changer mes mots de récupération_ (`words-change.ts`): whether the relay
 * takes new words, then they wait to be noted (`/phrase?change=1`). A change
 * of key already waiting for its own shows those: they replace the words too.
 * Resolves with null once there are words to show, or with what to say when
 * those noted before are in place.
 */
export async function changePhoneWords(): Promise<string | null> {
  if (await changeWaitsForWords()) return null;
  const key = await currentKey();
  if (key && (await changeWords(wordsAt(key.pocketId)))) return null;
  const made = await inTurn(() => startWordsChange(wordsDeps())).finally(
    wordsMoved,
  );
  return made === null ? WORDS_REPLACED : null;
}

/** _C’est noté_ for them: resolves once they are the Pocket's. */
export const notePhoneWordsChange = (words: readonly string[]): Promise<void> =>
  inTurn(() => noteWordsChange(wordsDeps(), words)).finally(wordsMoved);

const keptWordsListeners = new Set<() => void>();
function wordsMoved(): void {
  for (const listener of keptWordsListeners) listener();
}

/**
 * Told when `resumePhoneWords` marked the kept words (changed on another
 * device), or found them right again: the screens reading them (`useKeptPhrase`) read them again.
 */
export function subscribeKeptWords(listener: () => void): () => void {
  keptWordsListeners.add(listener);
  return () => {
    keptWordsListeners.delete(listener);
  };
}

/** Told when what is said of the words may have changed: `subscribeKeptWords`', and each step of a change of key. */
export function watchWords(listener: () => void): () => void {
  const stop = subscribeKeptWords(listener);
  changeListeners.add(listener);
  return () => {
    stop();
    changeListeners.delete(listener);
  };
}

/**
 * A noted change whose upload didn't land, sent again (with its tag), then the
 * kept words checked against the Pocket's envelope and marked when they
 * no longer open it (changed on another device, Y5): at launch, when
 * Réglages shows and when the app comes back. Never rejects; a refusal
 * (the previous words put back) is kept in `wordsNotice`.
 */
export const resumePhoneWords = (): Promise<void> => inTurn(resumeWords);

async function resumeWords(): Promise<void> {
  const deps = await Promise.resolve()
    .then(wordsDeps)
    .catch(() => null);
  // A sign-out runs: nothing to send any more.
  if (!deps) return;
  try {
    await uploadPendingWords(deps);
    if (await resumeWordsChange(deps)) {
      wordsMoved();
      wordsNotice.set(WORDS_REPLACED);
    }
  } catch (error) {
    if (error instanceof WordsChangedElsewhereError)
      wordsNotice.set(error.message);
    // Offline (still pending): nothing to check against.
    else return;
  }
  try {
    if (await checkKeptWords(deps)) {
      for (const listener of keptWordsListeners) listener();
    }
  } catch {
    // Offline: checked again at the next return.
  }
}
