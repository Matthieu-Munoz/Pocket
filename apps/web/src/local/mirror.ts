// A follower tab's copy of the leader's records (tabs.ts): a `LocalState`
// over the records the leader sends, whole at first, then only the changed
// ones. Read-only: every write goes through the leader.
import type {
  DataOf,
  Id,
  LocalRecord,
  LocalState,
  RecordKind,
} from "@pocket/shared";

const byId = (a: LocalRecord, b: LocalRecord) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const isLive = (r: LocalRecord) => r.deletedAt === null && r.data !== null;

export class MirrorState implements LocalState {
  private readonly byKind = new Map<RecordKind, Map<Id, LocalRecord>>();
  private readonly sorted = new Map<RecordKind, LocalRecord[]>();
  private readonly live = new Map<RecordKind, unknown[]>();

  /** Replaces every record. */
  reset(records: readonly LocalRecord[]): void {
    this.byKind.clear();
    this.sorted.clear();
    this.live.clear();
    this.apply(records);
  }

  /** Puts the newer versions the leader sent. */
  apply(records: readonly LocalRecord[]): void {
    for (const r of records) {
      let kind = this.byKind.get(r.kind);
      if (!kind) {
        kind = new Map();
        this.byKind.set(r.kind, kind);
      }
      kind.set(r.id, r);
      this.sorted.delete(r.kind);
      this.live.delete(r.kind);
    }
  }

  get<K extends RecordKind>(kind: K, id: Id): DataOf<K> | null {
    const r = this.byKind.get(kind)?.get(id);
    return r && isLive(r) ? (r.data as DataOf<K>) : null;
  }

  all<K extends RecordKind>(kind: K): DataOf<K>[] {
    let rows = this.live.get(kind);
    if (!rows) {
      rows = this.records(kind)
        .filter(isLive)
        .map((r) => r.data);
      this.live.set(kind, rows);
    }
    // A copy, as the store's: a caller may sort it in place.
    return [...rows] as DataOf<K>[];
  }

  record<K extends RecordKind>(kind: K, id: Id): LocalRecord<K> | null {
    return (this.byKind.get(kind)?.get(id) as LocalRecord<K>) ?? null;
  }

  records<K extends RecordKind>(kind: K): LocalRecord<K>[] {
    let rows = this.sorted.get(kind);
    if (!rows) {
      rows = [...(this.byKind.get(kind)?.values() ?? [])].sort(byId);
      this.sorted.set(kind, rows);
    }
    return [...rows] as LocalRecord<K>[];
  }
}
