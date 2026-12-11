// The export on Android (patterns.md § Export, screens/settings.md § Export;
// Phase 6 plan, Decisions: Export, Task D2). No Expo here: export-device.ts
// gives the download and the write, tests give fakes.
//
// The server generates the file (`GET export.json`, `GET export.zip`): the
// phone's cache isn't the whole history, so offline the export is online only
// (_Disponible en ligne_). What is queued is sent first; operations that
// still couldn't be sent are counted for the note under the buttons (_[n]
// opérations pas encore envoyées ne sont pas dans l’export._). The file is
// then written into the folder the system's picker (Storage Access
// Framework) gave. settings.md generates first, then opens the picker:
// `prepareExport`, then `saveExport`; `exportTo` does both for a folder
// already picked.
import type { IsoDate } from "@pocket/shared";
import type { DataStore } from "./store";

export type ExportKind = "json" | "zip";

export const EXPORT_MIME_TYPES: Record<ExportKind, string> = {
  json: "application/json",
  zip: "application/zip",
};

export type ExportDeps = {
  store: Pick<DataStore, "start" | "syncNow" | "isOnline" | "getStatus">;
  /** The server's file, and the name its `Content-Disposition` gives (null: none). Throws the `ApiError` when it fails. */
  download(
    kind: ExportKind,
  ): Promise<{ bytes: Uint8Array; fileName: string | null }>;
  /** Writes a new file into the picked folder; answers its URI (for _Ouvrir_). */
  write(
    folderUri: string,
    fileName: string,
    mimeType: string,
    bytes: Uint8Array,
  ): Promise<string>;
  /** Today in Paris (the file's date when the server names none). */
  today(): IsoDate;
};

/** The export downloaded, not yet saved. */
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

/** The file name a `Content-Disposition` header gives, if it is a plain name (never a path). */
export function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i.exec(
    header,
  );
  const name = (match?.[1] ?? match?.[2])?.trim();
  if (!name || /[/\\]/.test(name) || name.startsWith(".")) return null;
  return name;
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

/**
 * Sends the queue, then downloads the export. Offline, or the server out of
 * reach when sending: the online-only marker, nothing downloaded. A failed
 * download throws its `ApiError` (_L’export n’a pas abouti._).
 */
export async function prepareExport(
  deps: ExportDeps,
  kind: ExportKind,
): Promise<ExportOffline | ({ state: "ready" } & PreparedExport)> {
  const { store } = deps;
  await store.start();
  if (!store.isOnline()) return { state: "offline" };
  await store.syncNow();
  if (!store.isOnline()) return { state: "offline" };
  const { queued, failed } = store.getStatus();
  const { bytes, fileName } = await deps.download(kind);
  return {
    state: "ready",
    kind,
    bytes,
    fileName: fileName ?? exportFileName(kind, deps.today()),
    mimeType: EXPORT_MIME_TYPES[kind],
    unsent: queued + failed,
  };
}

/** Writes a prepared export into the picked folder. Throws when the write fails. */
export async function saveExport(
  deps: Pick<ExportDeps, "write">,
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

/** The whole export into a folder already picked. */
export async function exportTo(
  deps: ExportDeps,
  kind: ExportKind,
  folderUri: string,
): Promise<ExportOffline | ExportSaved> {
  const prepared = await prepareExport(deps, kind);
  if (prepared.state === "offline") return prepared;
  return saveExport(deps, prepared, folderUri);
}
