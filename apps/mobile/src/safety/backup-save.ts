// _Sauvegarder maintenant_ (backup.md § Saving): the recovery envelope of
// the phone's epoch first (the 12 words kept here and noted, else the
// relay's of this epoch; else the words come first: `NeedWordsError`, with
// new words kept here when sync is off and there are none), then
// the file sealed and checked, then the system's folder picker, the file
// written and the day kept. Cancelling the picker saves nothing.
//
// `sealFile` can't tell whether the envelope is the key's epoch's (Outcome
// of wave LA): an envelope made here from the words is opened back with
// them before anything is written; the relay's is taken only when it says
// it is this epoch's.
//
// The store's quarantine goes in too, its rows as they are: with sync off
// the file is the only other copy. A store that can't list them while it
// holds some gets no file rather than one that leaves them out unsaid.
import {
  base64urlToBytes,
  type CryptoProvider,
  envelopeForWords,
  type IsoDate,
  type LocalRecord,
  type SealedRow,
} from "@pocket/shared";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import type { KeptPhrase } from "@/keys/phrase-vault";
import { backupFileName, openBackup, sealBackup } from "./backup-file";
import type { BackupHistory } from "./backup-history";

/**
 * _Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord._: `kept` when
 * the words are on this phone, not noted yet (the words' screen next).
 */
export class NeedWordsError extends Error {
  readonly kept: boolean;

  constructor(kept: boolean) {
    super("backup: the 12 words come first");
    this.name = "NeedWordsError";
    this.kept = kept;
  }
}

/** The open store, as a backup takes it. */
export type OpenStore = {
  epoch: number;
  /** Every record, tombstones included. */
  records: LocalRecord[];
  /** The rows in quarantine, sealed; null when the store can't list them. */
  quarantined: readonly SealedRow[] | null;
  quarantineCount: number;
};

export type SaveDeps = {
  provider: CryptoProvider;
  /** The phone's data key (key-store.ts). */
  key: () => Promise<DataKeyEntry | null>;
  /** The open store; null when not open. */
  open: () => OpenStore | null;
  /** The 12 words kept on this phone for the Pocket. */
  words: (pocketId: DataKeyEntry["pocketId"]) => Promise<KeptPhrase | null>;
  /** `GET keys/envelope` (throws offline, and with sync off: there is none). */
  relayEnvelope: () => Promise<{ epoch: number; blob: string } | null>;
  /** The open Pocket's sync mode as last known. */
  syncMode: () => Promise<"cloud" | "local">;
  /**
   * New 12 words for this key, kept on the phone not noted (sync off only:
   * no envelope anywhere then, so nothing is left behind).
   */
  keepNewWords: (key: DataKeyEntry) => Promise<void>;
  /** The system's folder picker; null when cancelled. */
  pickFolder: () => Promise<string | null>;
  write: (folder: string, name: string, bytes: Uint8Array) => Promise<string>;
  today: () => IsoDate;
  history: BackupHistory;
};

type BuildDeps = Pick<
  SaveDeps,
  | "provider"
  | "key"
  | "open"
  | "words"
  | "relayEnvelope"
  | "syncMode"
  | "keepNewWords"
>;

async function envelopeOf(
  d: BuildDeps,
  key: DataKeyEntry,
): Promise<{ envelope: Uint8Array; words: string[] | null }> {
  const kept = await d.words(key.pocketId);
  if (kept) {
    if (!kept.noted) throw new NeedWordsError(true);
    return {
      envelope: await envelopeForWords(
        d.provider,
        kept.words,
        key.dataKey,
        key.epoch,
      ),
      words: kept.words,
    };
  }
  const relay = await d.relayEnvelope().catch(() => null);
  if (relay && relay.epoch === key.epoch) {
    return { envelope: base64urlToBytes(relay.blob), words: null };
  }
  // Sync off, a Pocket made on this phone only has no words yet: they are
  // made now, for this key, and noted first (backup.md § Saving, step 1).
  if ((await d.syncMode()) === "local") {
    await d.keepNewWords(key);
    throw new NeedWordsError(true);
  }
  throw new NeedWordsError(false);
}

/** The file of the open store, under the phone's key. */
export async function buildBackup(
  d: BuildDeps,
): Promise<{ key: DataKeyEntry; bytes: Uint8Array }> {
  const key = await d.key();
  const open = d.open();
  if (!key || !open) throw new Error("backup: the store is not open");
  if (open.epoch !== key.epoch) {
    throw new Error("backup: the store and the key differ in epoch");
  }
  const quarantined = open.quarantined ?? [];
  if (quarantined.length !== open.quarantineCount) {
    throw new Error("backup: the quarantine's rows can't be listed");
  }
  const { envelope, words } = await envelopeOf(d, key);
  const bytes = await sealBackup(
    d.provider,
    key,
    envelope,
    open.records,
    quarantined,
  );
  if (words) {
    // The words open what is about to be written, or nothing is.
    const back = await openBackup(d.provider, words, bytes);
    if (back.rows.length !== open.records.length + quarantined.length) {
      throw new Error("backup: the file doesn't hold every record");
    }
  }
  return { key, bytes };
}

/** `saved`, or `cancelled` in the picker (nothing saved, nothing shown). */
export async function saveBackupFile(
  d: SaveDeps,
): Promise<"saved" | "cancelled"> {
  const { key, bytes } = await buildBackup({
    provider: d.provider,
    key: d.key,
    open: d.open,
    words: d.words,
    relayEnvelope: d.relayEnvelope,
    syncMode: d.syncMode,
    keepNewWords: d.keepNewWords,
  });
  const folder = await d.pickFolder();
  if (folder === null) return "cancelled";
  const today = d.today();
  await d.write(folder, backupFileName(today), bytes);
  await d.history.save(key.pocketId, today);
  return "saved";
}
