// Last write wins per record (design §7.3). Every device and the relay pick
// the same winner, whichever order the versions arrive in: the merge is the
// maximum of a total order over a record's versions.
//
// The relay only compares clocks. A record sent again above a row nobody can
// open therefore has a clock later than its edit, and carries the edit's own
// (`origin`): devices compare those, so an old copy sent again never replaces
// a newer edit. The device that holds the newer one sends it again above.
import { compareHlc, originOf } from "./hlc";
import type { Hlc, LocalRecord, RecordKind } from "./types";

/**
 * The kinds whose ids are random (never a natural key, `idFor`), plus the
 * automatic entries, which a deleted entry never brings back (design §5.3).
 * For them a purged tombstone (`data` wiped after 30 days) is final: no
 * version made later can bring the row back, so a device back after 60 days
 * with an edit of a row purged meanwhile loses (Review Focus 1). A
 * natural-key record (an override, a close, a tag…) can be made again after
 * its purge, so for those the clock alone decides. Because the purge is
 * final, a device wipes tombstone data only when caught up
 * (`LocalStore.wipeTombstoneData`): a restore made elsewhere arrives first.
 */
const PURGE_IS_FINAL: ReadonlySet<RecordKind> = new Set<RecordKind>([
  "account",
  "pot",
  "group",
  "line",
  "transaction",
  "pendingTransfer",
  "closedMonthEdit",
  "device",
]);

/** A tombstone whose data has been wiped. */
export function isPurged(r: LocalRecord): boolean {
  return r.deletedAt !== null && r.data === null;
}

/** Whether a purged tombstone of this kind beats every version that still has data. */
export function purgeIsFinal(kind: RecordKind): boolean {
  return PURGE_IS_FINAL.has(kind);
}

type Aged = { hlc: Hlc; origin?: unknown };

/** > 0 when `a` holds the later edit; the same edit under two clocks goes to the higher. */
export function compareAge(a: Aged, b: Aged): number {
  return compareHlc(originOf(a), originOf(b)) || compareHlc(a.hlc, b.hlc);
}

/** The same edit sent again under `hlc`, a clock above the row it answers. */
export function repaired<R extends Aged>(record: R, hlc: Hlc): R {
  return stamped(record, hlc, originOf(record));
}

/** The record under a corrected clock: an earlier edit's clock stays with it. */
export function restamped<R extends Aged>(record: R, hlc: Hlc): R {
  const origin = originOf(record);
  const kept = origin !== record.hlc && compareHlc(origin, hlc) < 0;
  return stamped(record, hlc, kept ? origin : null);
}

/** The fields in the order `parseRecord` gives them, so a record is the same here and read back. */
function stamped<R extends Aged>(record: R, hlc: Hlc, origin: Hlc | null): R {
  const fields = Object.entries(record).flatMap(([key, value]) => {
    if (key === "origin") return [];
    if (key !== "hlc") return [[key, value]];
    return origin
      ? [
          ["hlc", hlc],
          ["origin", origin],
        ]
      : [["hlc", hlc]];
  });
  return Object.fromEntries(fields) as R;
}

/** > 0 when `a` wins over `b`, < 0 when `b` wins, 0 when they are the same version. */
export function compareVersions(a: LocalRecord, b: LocalRecord): number {
  if (purgeIsFinal(a.kind)) {
    const pa = isPurged(a);
    const pb = isPurged(b);
    if (pa !== pb) return pa ? 1 : -1;
  }
  const byClock = compareAge(a, b);
  if (byClock !== 0) return byClock;
  // The same clock (one version, or a tie that shouldn't happen): a
  // tombstone, then a wiped one, then the larger data, so both orders agree.
  const da = a.deletedAt !== null;
  const db = b.deletedAt !== null;
  if (da !== db) return da ? 1 : -1;
  const na = a.data === null;
  const nb = b.data === null;
  if (na !== nb) return na ? 1 : -1;
  const ja = JSON.stringify(a.data);
  const jb = JSON.stringify(b.data);
  return ja < jb ? -1 : ja > jb ? 1 : 0;
}

/**
 * The winner of two versions of one record: the later edit (ties: the
 * higher device id), except that a purged tombstone of a random-id kind
 * beats every version still holding data (`PURGE_IS_FINAL`). Returns `a`
 * when both are the same version.
 */
export function mergeRecord<K extends RecordKind>(
  a: LocalRecord<K>,
  b: LocalRecord<K>,
): LocalRecord<K> {
  return compareVersions(a, b) >= 0 ? a : b;
}
