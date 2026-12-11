// Last write wins per record (design §7.3). Stub until the store-core lane's
// Task S1.
import type { LocalRecord, RecordKind } from "./types";

/** The winner of two versions of one record: the higher clock (ties: the higher device id). */
export function mergeRecord<K extends RecordKind>(
  _a: LocalRecord<K>,
  _b: LocalRecord<K>,
): LocalRecord<K> {
  throw new Error("not implemented");
}
