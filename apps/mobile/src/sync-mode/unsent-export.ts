// _Exporter ces modifications_ (design §8.3: "the plain export of those
// changes"): the unsent changes alone, in the plain export's own format,
// read from a state that holds only their records. Pure; export-plain.ts
// saves it.
import type {
  DataOf,
  Id,
  LocalRecord,
  LocalState,
  RecordKind,
} from "@pocket/shared";

/** A `LocalState` over these records alone (tombstones kept, never live). */
export function onlyRecords(records: readonly LocalRecord[]): LocalState {
  const byKind = new Map<RecordKind, Map<Id, LocalRecord>>();
  for (const r of records) {
    const kind = byKind.get(r.kind) ?? new Map<Id, LocalRecord>();
    kind.set(r.id, r);
    byKind.set(r.kind, kind);
  }
  const sorted = (kind: RecordKind): LocalRecord[] =>
    [...(byKind.get(kind)?.values() ?? [])].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
  const live = (r: LocalRecord) => r.deletedAt === null && r.data !== null;
  return {
    get<K extends RecordKind>(kind: K, id: Id): DataOf<K> | null {
      const r = byKind.get(kind)?.get(id);
      return r && live(r) ? (r.data as DataOf<K>) : null;
    },
    all<K extends RecordKind>(kind: K): DataOf<K>[] {
      return sorted(kind)
        .filter(live)
        .map((r) => r.data as DataOf<K>);
    },
    record<K extends RecordKind>(kind: K, id: Id): LocalRecord<K> | null {
      return (byKind.get(kind)?.get(id) as LocalRecord<K> | undefined) ?? null;
    },
    records<K extends RecordKind>(kind: K): LocalRecord<K>[] {
      return sorted(kind) as LocalRecord<K>[];
    },
  };
}
