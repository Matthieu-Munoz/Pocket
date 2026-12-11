// The export, wired to the device (Phase 6 plan, Task D2): the server's file
// downloaded with `expo/fetch` (its bytes, as sent), written with
// expo-file-system into the folder the system's picker gave (Storage Access
// Framework, opening on Downloads). Screens call these; the logic is in
// export.ts, tested there.
import { ApiError, apiRoutes, ERROR_MESSAGES } from "@pocket/shared";
import { fetch } from "expo/fetch";
import { Directory } from "expo-file-system";
import { API_URL } from "./api";
import { dataStore } from "./device";
import {
  EXPORT_MIME_TYPES,
  type ExportDeps,
  type ExportKind,
  type ExportOffline,
  type ExportSaved,
  exportTo as exportWith,
  fileNameFromDisposition,
  type PreparedExport,
  prepareExport as prepareWith,
  saveExport as saveWith,
} from "./export";
import { deviceToday } from "./today";

export type {
  ExportKind,
  ExportOffline,
  ExportSaved,
  PreparedExport,
} from "./export";
export { exportUnsentText } from "./export";

/** A year of data takes a while to generate: longer than the sync's 30 s. */
const EXPORT_TIMEOUT_MS = 120_000;

/** The picker opens on Downloads (settings.md § Export). */
const DOWNLOADS =
  "content://com.android.externalstorage.documents/document/primary%3ADownload";

const PATHS: Record<ExportKind, string> = {
  json: apiRoutes.exportJson.path,
  zip: apiRoutes.exportZip.path,
};

async function download(
  kind: ExportKind,
): Promise<{ bytes: Uint8Array; fileName: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXPORT_TIMEOUT_MS);
  try {
    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await fetch(`${API_URL}${PATHS[kind]}`, {
        headers: { Accept: EXPORT_MIME_TYPES[kind] },
        signal: controller.signal,
      });
    } catch {
      throw new ApiError(0, "network", ERROR_MESSAGES.network);
    }
    if (!res.ok)
      throw new ApiError(
        res.status,
        res.status === 404 ? "not_found" : "server",
        ERROR_MESSAGES.server,
      );
    let bytes: Uint8Array;
    try {
      bytes = await res.bytes();
    } catch {
      // Cut halfway: nothing is written.
      throw new ApiError(0, "network", ERROR_MESSAGES.network);
    }
    return {
      bytes,
      fileName: fileNameFromDisposition(res.headers.get("content-disposition")),
    };
  } finally {
    clearTimeout(timer);
  }
}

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

function deps(): ExportDeps {
  return { store: dataStore(), download, write, today: () => deviceToday() };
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

/** Sends the queue, then downloads the export (settings.md: before the picker). */
export function prepareExport(
  kind: ExportKind,
): Promise<ExportOffline | ({ state: "ready" } & PreparedExport)> {
  return prepareWith(deps(), kind);
}

/** Writes a prepared export into the picked folder (then _Export prêt_ with _Ouvrir_). */
export function saveExport(
  prepared: PreparedExport,
  folderUri: string,
): Promise<ExportSaved> {
  return saveWith(deps(), prepared, folderUri);
}

/** The whole export into a folder already picked. */
export function exportTo(
  kind: ExportKind,
  folderUri: string,
): Promise<ExportOffline | ExportSaved> {
  return exportWith(deps(), kind, folderUri);
}
