// What the backup file saved at step 2 of turning sync off holds (sync.md §
// Turning sync off: "Step 2 downloads the backup itself", the browser holding
// the whole budget): every record, tombstones included. The file itself is
// `@pocket/shared`'s `sealBackup`, the one Android saves and restores.
import {
  type LocalRecord,
  type LocalState,
  RECORD_KINDS,
} from "@pocket/shared";

/** Every record of the state, tombstones included. */
export function allRecords(state: LocalState): LocalRecord[] {
  return RECORD_KINDS.flatMap((kind) => state.records(kind)) as LocalRecord[];
}
