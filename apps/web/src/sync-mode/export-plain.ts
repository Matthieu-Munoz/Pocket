// The plain export (_Exporter mes données_, JSON) from this browser's store:
// what it holds, its unsent changes included, as Réglages' export builds it
// (ui/settings/export-run.ts). Readable by anyone who gets the file
// (backup.md); offered where a copy is about to go: the data-home screen's
// unsent changes and the sign-out dialog (design §8.3, §8.5).
import { exportDataFrom, type IsoDate, type LocalState } from "@pocket/shared";
import { exportFile, saveFile } from "@/ui/settings/export-run";

/** Downloads `pocket-export-[date].json` built from `state`. */
export function downloadPlainExport(state: LocalState, today: IsoDate): void {
  const data = exportDataFrom(state, { exportedAt: new Date().toISOString() });
  const { blob, filename } = exportFile("json", data, today);
  saveFile(blob, filename);
}
