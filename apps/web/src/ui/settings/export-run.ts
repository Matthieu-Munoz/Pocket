// The web export (patterns.md § Export, settings.md § Export): the files
// built from the browser's store (local-first plan, Task WM1), the same as
// the export routes gave, and when to say _Préparation de l’export…_.
import {
  type ExportJson,
  exportFileName,
  exportJsonText,
  exportZip,
  type IsoDate,
} from "@pocket/shared";
import { SETTINGS_COPY } from "./settings-copy";

export type ExportKind = "csv" | "json";

/** Past this, the saving state gains _Préparation de l’export…_ (patterns § Export, step 1). */
export const SLOW_AFTER_MS = 2000;

/** `pocket-export-[date].zip` (the CSV files) or `.json`, from the data. */
export function exportFile(
  kind: ExportKind,
  data: ExportJson,
  today: IsoDate,
): { blob: Blob; filename: string } {
  if (kind === "json") {
    return {
      blob: new Blob([exportJsonText(data)], { type: "application/json" }),
      filename: exportFileName(today, "json"),
    };
  }
  return {
    blob: new Blob([exportZip(data) as Uint8Array<ArrayBuffer>], {
      type: "application/zip",
    }),
    filename: exportFileName(today, "zip"),
  };
}

/** Hands the file to the browser's download (an object URL on a link). */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  // After the click has handed the URL over.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * One export as the buttons run it (patterns § Export, web): `build` makes
 * and saves the file; past `SLOW_AFTER_MS` `setSlow(true)` shows
 * _Préparation de l’export…_ until it ends; then _Export prêt_, or _L’export
 * n’a pas abouti._ with _Réessayer_ (`retry`).
 */
export async function runExport(deps: {
  build: () => Promise<void>;
  setSlow: (on: boolean) => void;
  show: (
    text: string,
    action?: { label: string; onAction: () => void },
  ) => void;
  retry: () => void;
}): Promise<void> {
  deps.setSlow(false);
  const slowTimer = setTimeout(() => deps.setSlow(true), SLOW_AFTER_MS);
  try {
    await deps.build();
    clearTimeout(slowTimer);
    deps.setSlow(false);
    deps.show(SETTINGS_COPY.ready);
  } catch {
    clearTimeout(slowTimer);
    deps.setSlow(false);
    deps.show(SETTINGS_COPY.failed, {
      label: SETTINGS_COPY.retry,
      onAction: deps.retry,
    });
  }
}
