// The export, wired to the device (Phase 6 plan, Task D2): the file built
// from the local store (ui/settings/local-export.ts) is written with
// expo-file-system into the folder the system's picker gave (Storage Access
// Framework, opening on Downloads). The logic is in export.ts, tested there.
import { Directory } from "expo-file-system";
import {
  type ExportSaved,
  type PreparedExport,
  saveExport as saveWith,
} from "./export";

export type { ExportKind, ExportSaved, PreparedExport } from "./export";
export { exportUnsentText } from "./export";

/** The picker opens on Downloads (settings.md § Export). */
const DOWNLOADS =
  "content://com.android.externalstorage.documents/document/primary%3ADownload";

async function write(
  folderUri: string,
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
): Promise<string> {
  const file = new Directory(folderUri).createFile(fileName, mimeType);
  try {
    await file.write(bytes);
  } catch (error) {
    // A half-written file is not left behind.
    try {
      file.delete();
    } catch {}
    throw error;
  }
  return file.uri;
}

/**
 * The system's folder picker (Storage Access Framework, on Downloads): the
 * folder's URI, or null when the person cancels (nothing is saved and
 * nothing shown).
 */
export async function pickExportFolder(): Promise<string | null> {
  try {
    return (await Directory.pickDirectoryAsync(DOWNLOADS)).uri;
  } catch {
    return null;
  }
}

/** Writes a built export into the picked folder (then _Export prêt_ with _Ouvrir_). */
export function saveExport(
  prepared: PreparedExport,
  folderUri: string,
): Promise<ExportSaved> {
  return saveWith({ write }, prepared, folderUri);
}
