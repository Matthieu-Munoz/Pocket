// _Sauvegarder maintenant_ (backup.md § Saving): the recovery envelope of
// the phone's epoch first, made here from the 12 words kept and noted (else
// the words come first: `NeedWordsError`, with new words kept here when sync
// is off and there are none), then
// the file sealed and checked, then the system's folder picker, the file
// written and the day kept. Cancelling the picker saves nothing.
//
// `sealFile` can't tell what the envelope opens (Outcome of wave LA): it is
// always made here, and opened back with the words before anything is
// written. The relay's is never put in a file: nothing here could check it.
//
// The store's quarantine goes in too, its rows as they are: with sync off
// the file is the only other copy. A list that doesn't match the store's
// count gets no file rather than one that leaves rows out unsaid.
import {
  type CryptoProvider,
  envelopeForWords,
  type IsoDate,
  type LocalRecord,
  type SealedRow,
  sealBackup,
} from "@pocket/shared";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import type { KeptPhrase } from "@/keys/phrase-vault";
import { backupFileName, openBackup } from "./backup-file";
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
  /** The rows in quarantine, sealed (`LocalStore.quarantined()`). */
  quarantined: readonly SealedRow[];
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
  "provider" | "key" | "open" | "words" | "syncMode" | "keepNewWords"
>;

async function envelopeOf(
  d: BuildDeps,
  key: DataKeyEntry,
): Promise<{ envelope: Uint8Array; words: string[] }> {
  const kept = await d.words(key.pocketId);
  if (kept) {
    // To check: the person may have others written down. Sync off, nothing
    // can check them: new ones are made for this key.
    if (kept.doubted) return newWords(d, key);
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
  // Sync off, a Pocket made on this phone only has no words yet: they are
  // made now, for this key, and noted first (backup.md § Saving, step 1).
  return newWords(d, key);
}

/** The words come first: new ones to note (sync off), else the Pocket's typed here. */
async function newWords(d: BuildDeps, key: DataKeyEntry): Promise<never> {
  const local = (await d.syncMode()) === "local";
  if (local) await d.keepNewWords(key);
  throw new NeedWordsError(local);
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
  const quarantined = open.quarantined;
  if (quarantined.length !== open.quarantineCount) {
    throw new Error("backup: the quarantine's list and count differ");
  }
  const { envelope, words } = await envelopeOf(d, key);
  const bytes = await sealBackup(
    d.provider,
    key,
    envelope,
    open.records,
    quarantined,
  );
  // The words open what is about to be written, or nothing is.
  const back = await openBackup(d.provider, words, bytes);
  if (back.rows.length !== open.records.length + quarantined.length) {
    throw new Error("backup: the file doesn't hold every record");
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
