// Sync clients and follower tabs use these without opening the command engine.

import { BLOB_MAX_BYTES, PUSH_MAX_BYTES } from "../api/relay";
import { type LocalState, RECORD_KINDS, type SealedRow } from "./types";

/** The relay refuses a clock more than this far ahead of its own (design §7.1). */
export const MAX_CLOCK_AHEAD_MS = 5 * 60_000;

/** Stable across the leader and its mirrors, including deleted records. */
export function storeRevision(state: LocalState | null): string {
  return JSON.stringify(
    RECORD_KINDS.flatMap(
      (kind) =>
        state?.records(kind).map((r) => `${kind}:${r.id}:${r.hlc}`) ?? [],
    ).sort(),
  );
}

export function pushBatch(pending: readonly SealedRow[]): SealedRow[] {
  const rows: SealedRow[] = [];
  let bytes = 0;
  for (const r of pending) {
    if (r.blob.length > BLOB_MAX_BYTES) return rows.length ? rows : [r];
    // base64url plus field names, epoch and JSON framing.
    const size =
      Math.ceil(((r.blob.length + r.slot.length) * 4) / 3) + r.hlc.length + 64;
    if (rows.length && bytes + size > Math.floor(PUSH_MAX_BYTES * 0.9)) break;
    rows.push(r);
    bytes += size;
  }
  return rows;
}

/**
 * With Cloud Sync on, tombstone data is wiped only this soon after a
 * complete pull (design §7.5's "caught up"), so a restore made elsewhere is
 * pulled before the purge could beat it.
 */
export const CAUGHT_UP_MS = 30_000;

/** One pull, page after page: what `answerUnreadable` needs to know of it. */
export type PullPass = {
  /** The cursor the current page was pulled from. */
  from: number;
  /** Rows of this key's epoch read so far, and those that didn't open. */
  opened: number;
  closed: number;
  /** It began at `pullFrom`, before rows to read again. */
  recheck: boolean;
};
export const newPass = (from: number, recheck = false): PullPass => ({
  from,
  recheck,
  opened: 0,
  closed: 0,
});
