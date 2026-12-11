// Deterministic ids for natural keys (design §5.2): the only place one is
// made. UUID v8 from SHA-256 (a small synchronous SHA-256 in shared, no
// provider), as vectors.ts pins it. Stub until the store-core lane's Task S1.
import type { Id } from "../domain/primitives";
import type { RecordKind } from "./types";

/**
 * SHA-256 of UTF-8 `JSON.stringify(["pocket/id/v1", kind, ...key])`, first
 * 16 bytes, version 8 and the RFC 9562 variant. A tag's name is folded first
 * (NFC, lower case, accents kept). Keys: `settings` and `meta` [];
 * `monthStartRule` [fromMonth]; `lineOverride` [lineId, month]; an automatic
 * `transaction` [lineId, occurrenceMonth]; `tag` [name]; `monthClose`
 * [month]; a close's `carriedEntry` [month, lineId | "leftover"]; `checkIn`
 * [week].
 */
export function idFor(_kind: RecordKind, _key: readonly string[]): Id {
  throw new Error("not implemented");
}
