// What `plan.restore` needs of the store before a write: the store's `state`
// is live, so the plan's records are copied as they are (its rows never
// change in place, only which row a record holds does). Pure.
import type {
  DataOf,
  Id,
  LocalRecord,
  LocalState,
  RecordKind,
} from "@pocket/shared";

/** What `planRestoreOf` reads. */
const UNDONE = [
  "line",
  "lineOverride",
  "group",
  "pot",
  "transaction",
  "monthClose",
] as const satisfies readonly RecordKind[];

const isLive = (r: LocalRecord) => r.deletedAt === null && r.data !== null;

export function planCopyOf(state: LocalState): LocalState {
  const kinds = new Map<RecordKind, readonly LocalRecord[]>(
    UNDONE.map((kind) => [kind, state.records(kind)]),
  );
  const records = <K extends RecordKind>(kind: K) =>
    [...(kinds.get(kind) ?? [])] as LocalRecord<K>[];
  const record = <K extends RecordKind>(kind: K, id: Id) =>
    records(kind).find((r) => r.id === id) ?? null;
  return {
    records,
    record,
    all: <K extends RecordKind>(kind: K) =>
      records(kind)
        .filter(isLive)
        .map((r) => r.data as DataOf<K>),
    get: <K extends RecordKind>(kind: K, id: Id) => {
      const r = record(kind, id);
      return r && isLive(r) ? (r.data as DataOf<K>) : null;
    },
  };
}
