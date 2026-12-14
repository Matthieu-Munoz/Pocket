// The `.pocket` backup file (backup.md, design §8.6): `sealFile` around the
// Pocket's records, each sealed exactly as the relay holds it (slot, epoch,
// clock, blob), so a restore hands them to the store as one pulled page and
// the store checks each (schema, version, quarantine) as it checks the
// relay's. Tombstones go too: a deleted row stays deleted after a restore,
// and so do the rows the store keeps in quarantine, as they are (sealed, of
// any epoch): they come back in quarantine, counted, never dropped.
//
//   plain = UTF-8 JSON { v: 1, rows: [{ slot, epoch, hlc, blob }] }, the
//           byte fields base64url
//
// The file opens with the 12 words alone: its header carries the recovery
// envelope of the epoch it was sealed in.

import type { CryptoProvider } from "@pocket/shared";
import {
  base64urlToBytes,
  bytesToBase64url,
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
  recoveryKeyOf,
  resolveWord,
  type SealedRow,
  sealFile,
  sealRecord,
  slotOf,
} from "@pocket/shared";

const BODY_VERSION = 1;
const SLOT_BYTES = 16;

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

/** The file's body: the rows as JSON. */
export function encodeBackupRows(rows: readonly SealedRow[]): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify({
      v: BODY_VERSION,
      rows: rows.map((r) => ({
        slot: bytesToBase64url(r.slot),
        epoch: r.epoch,
        hlc: r.hlc,
        blob: bytesToBase64url(r.blob),
      })),
    }),
  );
}

const notBackup = (what: string) =>
  new BackupError("notBackup", `backup: ${what}`);

function bytesOf(value: unknown, what: string): Uint8Array {
  if (typeof value !== "string") throw notBackup(what);
  try {
    return base64urlToBytes(value);
  } catch {
    throw notBackup(what);
  }
}

/** The rows a body holds; `BackupError` `notBackup` when it isn't one. */
export function decodeBackupRows(plain: Uint8Array): SealedRow[] {
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw notBackup("not JSON");
  }
  if (
    typeof json !== "object" ||
    json === null ||
    Array.isArray(json) ||
    (json as { v?: unknown }).v !== BODY_VERSION ||
    !Array.isArray((json as { rows?: unknown }).rows)
  ) {
    throw notBackup("not a body");
  }
  return (json as { rows: unknown[] }).rows.map((raw) => {
    if (typeof raw !== "object" || raw === null) throw notBackup("row");
    const r = raw as Record<string, unknown>;
    const slot = bytesOf(r.slot, "slot");
    if (slot.length !== SLOT_BYTES) throw notBackup("slot length");
    if (
      typeof r.epoch !== "number" ||
      !Number.isSafeInteger(r.epoch) ||
      r.epoch < 1 ||
      typeof r.hlc !== "string"
    ) {
      throw notBackup("row");
    }
    return { slot, epoch: r.epoch, hlc: r.hlc, blob: bytesOf(r.blob, "blob") };
  });
}

/** The key a backup is sealed with: the phone's own (key-store.ts). */
export type BackupKey = { pocketId: Id; epoch: number; dataKey: Uint8Array };

/**
 * The file of `records` (every record, tombstones included) under `key`,
 * its header carrying `envelope`: the recovery envelope of `key.epoch`.
 * `asIs`: rows already sealed (the quarantine's), put in unchanged.
 */
export async function sealBackup(
  p: CryptoProvider,
  key: BackupKey,
  envelope: Uint8Array,
  records: readonly LocalRecord[],
  asIs: readonly SealedRow[] = [],
): Promise<Uint8Array> {
  const keys = await deriveKeys(p, key.dataKey, key.epoch);
  const rows: SealedRow[] = [];
  for (const record of records) {
    const slot = await slotOf(p, keys, record.kind, record.id);
    const blob = await sealRecord(
      p,
      keys,
      { pocketId: key.pocketId, slot, hlc: record.hlc },
      record,
    );
    rows.push({ slot, epoch: keys.epoch, hlc: record.hlc, blob });
  }
  for (const row of asIs) {
    rows.push({
      slot: row.slot,
      epoch: row.epoch,
      hlc: row.hlc,
      blob: row.blob,
    });
  }
  return sealFile(
    p,
    keys,
    { pocketId: key.pocketId, envelope },
    encodeBackupRows(rows),
  );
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
          ? notBackup("format")
          : new BackupError("wrongWords");
      },
    );
    return {
      pocketId: opened.pocketId,
      epoch: opened.epoch,
      dataKey: opened.dataKey,
      rows: decodeBackupRows(opened.plain),
    };
  } finally {
    recoveryKey.fill(0);
  }
}
