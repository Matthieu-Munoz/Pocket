// Deterministic ids for natural keys (design §5.2): the only place one is
// made. UUID v8 from SHA-256 (a small synchronous SHA-256 in shared, no
// provider), as vectors.ts pins it.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import type { Id } from "../domain/primitives";
import type { RecordKind } from "./types";

/**
 * SHA-256 of UTF-8 `JSON.stringify(["pocket/id/v1", kind, ...key])`, first
 * 16 bytes, version 8 and the RFC 9562 variant. A tag's name is folded first
 * (NFC, lower case, accents kept). Keys: `settings` and `meta` [];
 * `monthStartRule` [fromMonth]; `lineOverride` [lineId, month]; an automatic
 * `transaction` [lineId, occurrenceMonth] (or [lineId, occurrenceMonth,
 * dueDate] when a change of its account's day gave that month a second
 * payment); `tag` [name]; `monthClose`
 * [month]; `firstMonth` [], and what a start writes besides it, a
 * `transaction` ["firstMonth", "balance" | "early", accountId | lineId]; a
 * close's `carriedEntry` [month, lineId | "leftover"]; `checkIn`
 * [week]. A pending settlement uses the pending id and its previous
 * settlement so an undo opens a fresh generation.
 */
export function idFor(kind: RecordKind, key: readonly string[]): Id {
  const parts =
    kind === "tag" ? key.map((k) => k.normalize("NFC").toLowerCase()) : key;
  const b = sha256(
    utf8ToBytes(JSON.stringify(["pocket/id/v1", kind, ...parts])),
  ).slice(0, 16);
  b[6] = ((b[6] as number) & 0x0f) | 0x80; // version 8
  b[8] = ((b[8] as number) & 0x3f) | 0x80; // the RFC 9562 variant
  const h = bytesToHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` as Id;
}

/** Two offline confirmations of the same slip share a transaction. After
 * undo, never reuse the previous transaction or its purged tombstone. */
export function settlementId(pending: Id, previous?: Id | null): Id {
  return idFor("transaction", ["pendingTransfer", pending, previous ?? ""]);
}
