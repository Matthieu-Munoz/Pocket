// The export on Android (patterns.md § Export, screens/settings.md § Export;
// Phase 6 plan, Decisions: Export, Task D2). The file is built on the phone
// from the local store (ui/settings/local-export.ts, local-first Task RMT1);
// here are its kinds, its name, the note for operations not in it, and the
// write into the folder the system's picker (Storage Access Framework)
// gave. settings.md builds first, then opens the picker. No Expo here:
// export-device.ts gives the picker and the write, tests give fakes.
import type { IsoDate } from "@pocket/shared";

export type ExportKind = "json" | "zip";

export const EXPORT_MIME_TYPES: Record<ExportKind, string> = {
  json: "application/json",
  zip: "application/zip",
};

export type ExportDeps = {
  /** Writes a new file into the picked folder; answers its URI (for _Ouvrir_). */
  write(
    folderUri: string,
    fileName: string,
    mimeType: string,
    bytes: Uint8Array,
  ): Promise<string>;
};

/** The export built, not yet saved. */
export type PreparedExport = {
  kind: ExportKind;
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  /** Operations still on the phone only: not in the file. */
  unsent: number;
};

/** Offline (or the server out of reach): the export is online only. */
export type ExportOffline = { state: "offline" };

export type ExportSaved = {
  state: "saved";
  /** The written file (content URI), for _Ouvrir_. */
  uri: string;
  fileName: string;
  unsent: number;
};

/** `pocket-export-2026-12-13.json` / `.zip`, with Paris's date. */
export function exportFileName(kind: ExportKind, today: IsoDate): string {
  return `pocket-export-${today}.${kind}`;
}

/**
 * The note under the export buttons when operations couldn't be sent first
 * (09-content § Settings; the singular follows its plural); null with none.
 */
export function exportUnsentText(n: number): string | null {
  if (n <= 0) return null;
  return n === 1
    ? "1 opération pas encore envoyée n’est pas dans l’export."
    : `${n} opérations pas encore envoyées ne sont pas dans l’export.`;
}

/** Writes a prepared export into the picked folder. Throws when the write fails. */
export async function saveExport(
  deps: ExportDeps,
  prepared: PreparedExport,
  folderUri: string,
): Promise<ExportSaved> {
  const uri = await deps.write(
    folderUri,
    prepared.fileName,
    prepared.mimeType,
    prepared.bytes,
  );
  return {
    state: "saved",
    uri,
    fileName: prepared.fileName,
    unsent: prepared.unsent,
  };
}
