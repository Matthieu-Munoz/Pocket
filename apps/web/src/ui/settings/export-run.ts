// The web export (patterns.md § Export, settings.md § Export): the file from
// the export route, and when to say _Préparation de l’export…_.
import { apiRoutes, type IsoDate } from "@pocket/shared";

export type ExportKind = "csv" | "json";

/** `fetch`, or the app's tracked one (export-section.tsx). */
export type ExportFetch = (url: string, init: RequestInit) => Promise<Response>;

export const EXPORT_PATHS: Record<ExportKind, string> = {
  csv: apiRoutes.exportZip.path,
  json: apiRoutes.exportJson.path,
};

/** Past this, the saving state gains _Préparation de l’export…_ (patterns § Export, step 1). */
export const SLOW_AFTER_MS = 2000;

/** The server's `Content-Disposition` name, else `pocket-export-[date].zip` / `.json`. */
export function filenameOf(
  disposition: string | null,
  kind: ExportKind,
  today: IsoDate,
): string {
  const named = disposition ? /filename="([^"]+)"/.exec(disposition) : null;
  return (
    named?.[1] ?? `pocket-export-${today}.${kind === "csv" ? "zip" : "json"}`
  );
}

/**
 * Fetches the export; `onSlow` once it has taken more than 2 s. Rejects on
 * an error answer or none (the caller shows _L’export n’a pas abouti._).
 */
export async function fetchExport(
  kind: ExportKind,
  today: IsoDate,
  deps: { fetch: ExportFetch; onSlow: () => void },
): Promise<{ blob: Blob; filename: string }> {
  const timer = setTimeout(deps.onSlow, SLOW_AFTER_MS);
  try {
    const res = await deps.fetch(EXPORT_PATHS[kind], { cache: "no-store" });
    if (!res.ok) throw new Error(`export answered ${res.status}`);
    const blob = await res.blob();
    return {
      blob,
      filename: filenameOf(res.headers.get("Content-Disposition"), kind, today),
    };
  } finally {
    clearTimeout(timer);
  }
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
