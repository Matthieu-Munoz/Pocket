// _Mes données_' export on Android (settings.md § Export, § States;
// patterns.md § Export): the server's file is generated first (what is
// queued is sent before), then the system's folder picker opens, then the
// file is written there. Cancelling the picker saves nothing and shows
// nothing. The device parts (download, picker, write) are mobile-habits-
// data's `export-device.ts`; this is the order and what each outcome shows.
import {
  type ExportKind,
  type ExportOffline,
  type ExportSaved,
  exportUnsentText,
  type PreparedExport,
} from "@/data/export";
import { SETTINGS_COPY as C } from "./copy";

export type ExportFlowDeps = {
  prepare(
    kind: ExportKind,
  ): Promise<ExportOffline | ({ state: "ready" } & PreparedExport)>;
  /** The picked folder, or null when cancelled. */
  pick(): Promise<string | null>;
  save(prepared: PreparedExport, folderUri: string): Promise<ExportSaved>;
};

export type ExportOutcome =
  | { kind: "saved"; saved: ExportSaved; mimeType: string }
  | { kind: "cancelled" }
  | { kind: "offline" }
  | { kind: "failed" };

export async function runExport(
  deps: ExportFlowDeps,
  kind: ExportKind,
): Promise<ExportOutcome> {
  try {
    const prepared = await deps.prepare(kind);
    if (prepared.state === "offline") return { kind: "offline" };
    const folder = await deps.pick();
    if (folder === null) return { kind: "cancelled" };
    const saved = await deps.save(prepared, folder);
    return { kind: "saved", saved, mimeType: prepared.mimeType };
  } catch {
    return { kind: "failed" };
  }
}

export type ExportOutcomeView = {
  snackbar: {
    message: string;
    /** _Ouvrir_ (the saved file), _Réessayer_, or none. */
    action: "open" | "retry" | null;
  } | null;
  /** _2 opérations pas encore envoyées ne sont pas dans l’export._ after a save. */
  unsent: string | null;
};

export function exportOutcomeView(outcome: ExportOutcome): ExportOutcomeView {
  switch (outcome.kind) {
    case "saved":
      return {
        snackbar: { message: C.exportReady, action: "open" },
        unsent: exportUnsentText(outcome.saved.unsent),
      };
    case "failed":
      return {
        snackbar: { message: C.exportFailed, action: "retry" },
        unsent: null,
      };
    case "offline":
      return {
        snackbar: { message: C.onlineOnly, action: null },
        unsent: null,
      };
    case "cancelled":
      return { snackbar: null, unsent: null };
  }
}
