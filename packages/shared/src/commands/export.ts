// The export from the local state (Phase 6's builders reused as they are:
// `exportJsonText`, `exportZip`, `csvFiles`). Stub until Task P4.
import type { ExportJson } from "../api/export";
import type { LocalState } from "../local/types";

export function exportDataFrom(_state: LocalState): ExportJson {
  throw new Error("not implemented");
}
