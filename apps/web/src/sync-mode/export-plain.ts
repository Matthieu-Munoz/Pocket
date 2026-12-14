// The plain export (_Exporter mes données_, JSON) from this browser's store:
// what it holds, its unsent changes included, as Réglages' export builds it
// (ui/settings/export-run.ts). Readable by anyone who gets the file
// (backup.md); offered where a copy is about to go: the data-home screen's
// unsent changes and the sign-out dialog (design §8.3, §8.5).
//
// _Exporter ces modifications_ exports only the changes no relay has (the
// store's outbox, `unsentRecords`), in the same format: the plain export of
// those changes (design §8.3), not the whole budget.
import {
  type DataOf,
  type ExportJson,
  exportDataFrom,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  type RecordKind,
} from "@pocket/shared";
import { exportFile, saveFile } from "@/ui/settings/export-run";

/** Downloads `pocket-export-[date].json` built from `state`. */
export function downloadPlainExport(state: LocalState, today: IsoDate): void {
  const data = exportDataFrom(state, { exportedAt: new Date().toISOString() });
  const { blob, filename } = exportFile("json", data, today);
  saveFile(blob, filename);
}

/** The plain export of `records` alone (the unsent ones). */
export function unsentExportData(
  records: readonly LocalRecord[],
  opts: { exportedAt: string },
): ExportJson {
  return exportDataFrom(stateOf(records), opts);
}

/** Downloads `pocket-export-[date].json` of the unsent `records` only. */
export function downloadUnsentExport(
  records: readonly LocalRecord[],
  today: IsoDate,
): void {
  const data = unsentExportData(records, {
    exportedAt: new Date().toISOString(),
  });
  const { blob, filename } = exportFile("json", data, today);
  saveFile(blob, filename);
}

/** A read-only `LocalState` over `records` (tombstones read as missing, sorted by id). */
function stateOf(records: readonly LocalRecord[]): LocalState {
  const byKind = new Map<RecordKind, LocalRecord[]>();
  for (const r of records) {
    const list = byKind.get(r.kind) ?? [];
    list.push(r);
    byKind.set(r.kind, list);
  }
  for (const list of byKind.values()) {
    list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  const live = (r: LocalRecord) => r.deletedAt === null && r.data !== null;
  const find = (kind: RecordKind, id: Id) =>
    byKind.get(kind)?.find((r) => r.id === id) ?? null;
  return {
    get<K extends RecordKind>(kind: K, id: Id): DataOf<K> | null {
      const r = find(kind, id);
      return r && live(r) ? (r.data as DataOf<K>) : null;
    },
    all<K extends RecordKind>(kind: K): DataOf<K>[] {
      return (byKind.get(kind) ?? [])
        .filter(live)
        .map((r) => r.data as DataOf<K>);
    },
    record<K extends RecordKind>(kind: K, id: Id): LocalRecord<K> | null {
      return find(kind, id) as LocalRecord<K> | null;
    },
    records<K extends RecordKind>(kind: K): LocalRecord<K>[] {
      return [...(byKind.get(kind) ?? [])] as LocalRecord<K>[];
    },
  };
}
