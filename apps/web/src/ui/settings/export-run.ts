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
