// The export from the phone's local store (local-first, Task RMT1): the
// whole history is on the phone, so the file is built here, offline as
// online, with the web's own builders (`exportDataFrom`, `exportJsonText`,
// `exportZip`). Nothing waits to be sent that the file would miss: every
// write is in the store first, so `unsent` is 0.
import {
  exportDataFrom,
  exportJsonText,
  exportZip,
  type IsoDate,
  type LocalState,
} from "@pocket/shared";
import {
  EXPORT_MIME_TYPES,
  type ExportKind,
  exportFileName,
  type PreparedExport,
} from "@/data/export";

/** The file for `kind`, ready for the folder picker (`runExport`'s `prepare`). */
export function prepareLocalExport(
  state: LocalState,
  kind: ExportKind,
  today: IsoDate,
  exportedAt: string,
): { state: "ready" } & PreparedExport {
  const data = exportDataFrom(state, { exportedAt });
  const bytes =
    kind === "json"
      ? new TextEncoder().encode(exportJsonText(data))
      : exportZip(data);
  return {
    state: "ready",
    kind,
    bytes,
    fileName: exportFileName(kind, today),
    mimeType: EXPORT_MIME_TYPES[kind],
    unsent: 0,
  };
}
