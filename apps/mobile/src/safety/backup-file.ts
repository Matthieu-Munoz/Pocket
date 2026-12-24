// The `.pocket` backup file on the phone (backup.md, design §8.6). Its body is
// shared with the web (`@pocket/shared` crypto/backup.ts): the Pocket's
// records, each sealed exactly as the relay holds it, so a restore hands them
// to the store as pulled pages and the store checks each (schema, version,
// quarantine) as it checks the relay's. Tombstones go too: a deleted row
// stays deleted after a restore, and so do the rows the store keeps in
// quarantine, as they are (sealed, of any epoch): they come back in
// quarantine, counted, never dropped.
//
// The file opens with the 12 words alone: its header carries the recovery
// envelope of the epoch it was sealed in.

import type { BackupKey, CryptoProvider } from "@pocket/shared";
import {
  CryptoError,
  deriveKeys,
  type Id,
  type IsoDate,
  type LocalRecord,
  openFileWithRecoveryKey,
  openRecord,
  PhraseError,
  phraseEntropy,
  type RecordKind,
  readBackupRows,
  recoveryKeyOf,
  resolveWord,
  type SealedRow,
  sealRecord,
  slotOf,
} from "@pocket/shared";

/**
 * Why a file can't be restored: under step 1, not a Pocket backup
 * (`notBackup`) or another account's Pocket (`otherPocket`); under the
 * words, words that don't open it (`wrongWords`).
 */
export type BackupErrorKind = "notBackup" | "wrongWords" | "otherPocket";

export class BackupError extends Error {
  readonly kind: BackupErrorKind;

  constructor(kind: BackupErrorKind, message?: string) {
    super(message ?? `backup: ${kind}`);
    this.name = "BackupError";
    this.kind = kind;
  }
}

/** `pocket-2026-12-11.pocket` (backup.md § Saving). */
export function backupFileName(today: IsoDate): string {
  return `pocket-${today}.pocket`;
}

/**
 * A backup's rows sealed again under `to` (the phone's own key), when the
 * file was sealed under `from`, another epoch's: old words still open the
 * backups made before they changed (backup.md § States), and the store reads
 * only its own epoch. Each row of `from`'s epoch is opened and sealed again,
 * its record and clock unchanged, in its slot under `to`. A row that doesn't
 * open (the quarantine's, of any epoch) goes as it is: the store keeps it
 * aside, counted. A record of a newer version than this app reads is sealed
 * again as it is too, so a later app still reads it.
 */
export async function resealRows(
  p: CryptoProvider,
  from: BackupKey,
  to: BackupKey,
  rows: readonly SealedRow[],
): Promise<SealedRow[]> {
  if (from.epoch === to.epoch) return [...rows];
  const fromKeys = await deriveKeys(p, from.dataKey, from.epoch);
  const toKeys = await deriveKeys(p, to.dataKey, to.epoch);
  const out: SealedRow[] = [];
  for (const row of rows) {
    const record =
      row.epoch === from.epoch
        ? await openRecord(
            p,
            fromKeys,
            { pocketId: from.pocketId, slot: row.slot, hlc: row.hlc },
            row.blob,
          ).catch(() => null)
        : null;
    const r = record as { kind?: unknown; id?: unknown; hlc?: unknown } | null;
    if (
      r === null ||
      typeof r !== "object" ||
      typeof r.kind !== "string" ||
      typeof r.id !== "string" ||
      r.hlc !== row.hlc
    ) {
      out.push(row);
      continue;
    }
    const slot = await slotOf(p, toKeys, r.kind as RecordKind, r.id as Id);
    const blob = await sealRecord(
      p,
      toKeys,
      { pocketId: to.pocketId, slot, hlc: row.hlc },
      record as LocalRecord,
    );
    out.push({ slot, epoch: toKeys.epoch, hlc: row.hlc, blob });
  }
  return out;
}

/** What a backup gives once the words open it. */
export type OpenedBackup = BackupKey & { rows: SealedRow[] };

/** The recovery key of 12 typed words (accents, case, four letters). */
async function recoveryKeyOfWords(
  p: CryptoProvider,
  words: readonly string[],
): Promise<Uint8Array> {
  let entropy: Uint8Array;
  try {
    entropy = phraseEntropy(words.map((w) => resolveWord(w) ?? w));
  } catch (error) {
    if (error instanceof PhraseError) throw new BackupError("wrongWords");
    throw error;
  }
  try {
    return await recoveryKeyOf(p, entropy);
  } finally {
    entropy.fill(0);
  }
}

/**
 * The backup opened with the 12 words. Throws `BackupError`: `notBackup`
 * (not a Pocket file, cut short, a changed byte of the body), `wrongWords`
 * (words that don't open its envelope, or aren't 12 words of the list).
 */
export async function openBackup(
  p: CryptoProvider,
  words: readonly string[],
  file: Uint8Array,
): Promise<OpenedBackup> {
  const recoveryKey = await recoveryKeyOfWords(p, words);
  try {
    const opened = await openFileWithRecoveryKey(p, recoveryKey, file).catch(
      (error: unknown) => {
        if (!(error instanceof CryptoError)) throw error;
        // `format`: the header says it isn't one. `tampered`: the envelope
        // didn't open (the words), or the body didn't (a changed byte); the
        // words opened the envelope only if a data key came out, which
        // `openFileWithRecoveryKey` doesn't say, so both read as the words.
        throw error.reason === "format"
          ? new BackupError("notBackup", "backup: format")
          : new BackupError("wrongWords");
      },
    );
    const key: BackupKey = {
      pocketId: opened.pocketId,
      epoch: opened.epoch,
      dataKey: opened.dataKey,
    };
    const rows = await readBackupRows(p, key, opened.plain).catch(
      (error: unknown) => {
        if (error instanceof CryptoError && error.reason === "format") {
          throw new BackupError("notBackup", error.message);
        }
        throw error;
      },
    );
    return { ...key, rows };
  } finally {
    recoveryKey.fill(0);
  }
}
