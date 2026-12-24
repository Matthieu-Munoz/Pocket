// Cloud Sync on and off from the phone, and the data home's ways out
// (local-first design §8.2–§8.4; docs/design/screens/sync.md), over the
// API and the platform's parts given as deps, so they run in Node.
//
// - `turnSyncOn` (only from the data home, online): `POST pocket/sync-mode
//   {cloud}`, then the recovery envelope (the 12 words kept here, or new
//   ones, kept before their envelope goes up), then every record this phone
//   holds, sealed in its slot, in batches with the progress; then this
//   phone's own mode. The relay takes the envelope and the records only once
//   the mode is `cloud` (wave LA: the plan's order, the design's §8.2 lists
//   the mode last). Safe to run again after a kill: an envelope its words
//   open is its own (not sent twice), the records go again (the relay keeps
//   the newest version per slot). An envelope its words don't open is
//   another device's: it stops, sends nothing.
// - `turnSyncOff` (from any device, online): this phone the home, its
//   outbox is sent and its copy caught up first (`sendFirst`), then `POST
//   pocket/sync-mode {local, home}`; the server deletes its copy, and this
//   phone keeps `local`. Another phone the home: nothing shows the home
//   pulled what this phone sent (the server keeps no device's pull position
//   yet), so nothing is pushed just to be deleted: after the server, this
//   phone stops (its old copy never syncs again) and keeps its own changes
//   since five minutes before the home was last seen as unsent, listed with
//   their export on the 'after' screen, deleted only with SUPPRIMER.
// - `startFresh` (_Recommencer à zéro sur cet appareil_, RECOMMENCER typed):
//   `POST pocket/home`, then a new key opens an empty store, sync off.
// - `keepThisPhone` (the old phone's _Garder les données de cet appareil_):
//   this phone the home (sync off: `POST pocket/home`; sync back on with the
//   other budget: `POST pocket/sync-mode {local, this phone}`, which deletes
//   that budget's copy), then `turnSyncOn` with this phone's budget; the
//   other phone's budget then is no longer the Pocket's.
import {
  type ApiClient,
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  type CryptoProvider,
  type Device,
  dataKeyFromWords,
  deriveKeys,
  envelopeForWords,
  type Id,
  type KeyEnvelope,
  keyProofOf,
  newDataKey,
  newPhrase,
  type OfferedRecord,
  offerRecords,
  type SyncMode,
} from "@pocket/shared";

export type FlowApi = Pick<
  ApiClient,
  | "pocketSyncMode"
  | "pocketHome"
  | "keysEnvelopeGet"
  | "keysEnvelopePut"
  | "syncPush"
>;

/** The envelope on the relay isn't this phone's (its words don't open it). */
export class AnotherEnvelopeError extends Error {
  constructor() {
    super("sync-mode: the relay holds another device's envelope");
    this.name = "AnotherEnvelopeError";
  }
}

export type TurnOnDeps = {
  api: FlowApi;
  provider: CryptoProvider;
  pocketId: Id;
  /** This phone's data key, as it is now. */
  key(): Promise<{ dataKey: Uint8Array; epoch: number }>;
  /** The Pocket is at another epoch: the store and its key go to it (`LocalController.adoptEpoch`). */
  adoptEpoch(epoch: number): Promise<void>;
  /** The 12 words kept here, or null. */
  words(): Promise<string[] | null>;
  /** Keeps new words (before their envelope goes up). */
  keepWords(words: string[]): Promise<void>;
  /** Every record this phone holds, tombstones and those set aside included. */
  records(): Promise<readonly OfferedRecord[]>;
  /** The upload is running (kept: a kill resumes it at the next launch). */
  setUploading(on: boolean): Promise<void>;
  setSyncMode(mode: SyncMode): Promise<void>;
  /** 0 to 1, after each batch. */
  onProgress?(fraction: number): void;
  batchSize?: number;
};

export async function turnSyncOn(
  deps: TurnOnDeps,
): Promise<{ newWords: string[] | null }> {
  // Marked before the request: a kill once the server took it resumes the
  // upload at the next launch (else the Pocket is `cloud` and this phone,
  // keeping `local`, reads as no longer the home). The server's refusal
  // (another phone is the home) lifts it: nothing to resume. Offline, it
  // stays: the request may have landed.
  await deps.setUploading(true);
  const proof = await keyProofOf(deps.provider, (await deps.key()).dataKey);
  let epoch: number;
  try {
    const info = await deps.api.pocketSyncMode({
      body: { mode: "cloud", proof },
    });
    epoch = info.keyEpoch;
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500
    ) {
      await deps.setUploading(false);
    }
    throw error;
  }

  // Before anything is sealed: what goes up is under the Pocket's epoch.
  await deps.adoptEpoch(epoch);
  const key = await deps.key();
  let words = await deps.words();
  let newWords: string[] | null = null;
  const { envelope } = await deps.api.keysEnvelopeGet();
  if (envelope !== null) {
    // Run again: this phone's own envelope (its words open it, onto this
    // phone's key). Another device's: another phone made the Pocket `cloud`
    // with its budget; the mark goes, so this phone reads as no longer the
    // home (`notHome`) instead of coming back here.
    if (!words || !(await opensOnto(deps.provider, key, words, envelope))) {
      await deps.setUploading(false);
      throw new AnotherEnvelopeError();
    }
  } else {
    if (!words) {
      words = newPhrase(deps.provider);
      await deps.keepWords(words);
      newWords = words;
    }
    const blob = await envelopeForWords(
      deps.provider,
      words,
      key.dataKey,
      key.epoch,
    );
    // No `replaces`: with sync off the server deleted every envelope.
    await deps.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch: key.epoch,
        blob: bytesToBase64url(blob),
        proof,
      },
    });
  }

  const records = await deps.records();
  const keys = await deriveKeys(deps.provider, key.dataKey, key.epoch);
  let sent = 0;
  deps.onProgress?.(records.length === 0 ? 1 : 0);
  await offerRecords(
    {
      provider: deps.provider,
      api: deps.api,
      pocketId: deps.pocketId,
      batchSize: deps.batchSize,
    },
    keys,
    records,
    (batch) => {
      sent += batch.length;
      deps.onProgress?.(sent / records.length);
    },
  );
  // Now the runner sends what the outbox holds (written with sync off).
  await deps.setSyncMode("cloud");
  await deps.setUploading(false);
  return { newWords };
}

/** Whether `words` open `envelope` onto this phone's own data key. */
async function opensOnto(
  provider: CryptoProvider,
  own: { dataKey: Uint8Array },
  words: readonly string[],
  envelope: KeyEnvelope,
): Promise<boolean> {
  try {
    const key = await dataKeyFromWords(
      provider,
      words,
      base64urlToBytes(envelope.blob),
      envelope.epoch,
    );
    return (
      key.length === own.dataKey.length &&
      key.every((b, i) => b === own.dataKey[i])
    );
  } catch {
    // Wrong words, or not a phrase at all: not this phone's envelope.
    return false;
  }
}

/** The server's refusals of the chosen home (`POST pocket/sync-mode {local}`, 409). */
export type HomeRefusal = "homeNotCaughtUp" | "homeStopped";

function homeRefusal(error: unknown): HomeRefusal | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  if (error.code === "home_not_caught_up") return "homeNotCaughtUp";
  if (error.code === "home_stopped") return "homeStopped";
  return null;
}

export async function turnSyncOff(deps: {
  api: Pick<FlowApi, "pocketSyncMode">;
  home: Pick<Device, "id" | "lastSeenAt">;
  deviceId: Id;
  /** What shows this phone's key (`PocketKeys.proof`). */
  proof: string;
  /** As `TurnOnDeps.adoptEpoch`. */
  adoptEpoch(epoch: number): Promise<void>;
  /** Sends this phone's outbox and pulls; false when not everything went or it isn't caught up. */
  sendFirst(): Promise<boolean>;
  setSyncMode(mode: SyncMode): Promise<void>;
  /** Marks this phone's copy stopped, then keeps `local` (its runner leaves the relay alone). */
  stop(): Promise<void>;
  /** This phone's own changes pushed past the home's pull position back among the unsent ones. */
  keepOwnUnsent(home: { pulledSeq: number }): Promise<number>;
}): Promise<"done" | "notCaughtUp" | HomeRefusal> {
  const body = {
    mode: "local" as const,
    homeDeviceId: deps.home.id,
    proof: deps.proof,
  };
  // The server refuses a home that hasn't pulled everything, or one that was
  // stopped: nothing changed, the step says so.
  type Answer =
    | { info: Awaited<ReturnType<FlowApi["pocketSyncMode"]>> }
    | { refused: HomeRefusal };
  const ask = async (): Promise<Answer> => {
    try {
      return { info: await deps.api.pocketSyncMode({ body }) };
    } catch (error) {
      const refused = homeRefusal(error);
      if (refused) return { refused };
      throw error;
    }
  };
  if (deps.home.id === deps.deviceId) {
    if (!(await deps.sendFirst())) return "notCaughtUp";
    const answer = await ask();
    if ("refused" in answer) return answer.refused;
    await deps.setSyncMode("local");
    if (answer.info) await deps.adoptEpoch(answer.info.keyEpoch);
    return "done";
  }
  const answer = await ask();
  if ("refused" in answer) return answer.refused;
  await deps.stop();
  await deps.keepOwnUnsent({
    pulledSeq: answer.info?.homeDevice?.pulledSeq ?? 0,
  });
  return "done";
}

export async function startFresh(deps: {
  api: Pick<FlowApi, "pocketHome">;
  provider: CryptoProvider;
  pocketId: Id;
  deviceId: Id;
  startWithKey(
    entry: {
      pocketId: Id;
      deviceId: Id;
      dataKey: Uint8Array;
      epoch: number;
    },
    initialMode: "local",
  ): Promise<unknown>;
}): Promise<void> {
  const dataKey = newDataKey(deps.provider);
  // Another key for the Pocket: the server raises the epoch and answers it.
  const info = await deps.api.pocketHome({
    body: { proof: await keyProofOf(deps.provider, dataKey) },
  });
  // Persist local-only mode before the first open can launch a relay pull.
  await deps.startWithKey(
    {
      pocketId: deps.pocketId,
      deviceId: deps.deviceId,
      dataKey,
      epoch: info.keyEpoch,
    },
    "local",
  );
}

export async function keepThisPhone(
  deps: TurnOnDeps & {
    /** The Pocket's mode (`GET me`). */
    mode: SyncMode;
    deviceId: Id;
  },
): Promise<{ newWords: string[] | null }> {
  // `POST pocket/home` only takes a Pocket with sync off; with sync back on
  // (the other phone turned it on with its budget), turning it off with
  // this phone as the home deletes that budget's copy the same way.
  const proof = await keyProofOf(deps.provider, (await deps.key()).dataKey);
  const info =
    deps.mode === "local"
      ? await deps.api.pocketHome({ body: { proof } })
      : await deps.api.pocketSyncMode({
          body: { mode: "local", homeDeviceId: deps.deviceId, proof },
        });
  // The key took over from another one: the server may have raised its epoch.
  await deps.adoptEpoch(info.keyEpoch);
  return turnSyncOn(deps);
}
