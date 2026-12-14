// _Exporter mes données_ from the phone's store (local-only, LO2): the
// sign-out dialog's export, the stopped phone's and the old phone's. The
// plain JSON export, unsent changes included (they are in the store's
// state), through the system's folder picker. _Exporter ces modifications_
// saves the unsent changes alone, in the same format.
import { pickExportFolder, saveExport } from "@/data/export-device";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import { prepareLocalExport } from "@/ui/settings/local-export";
import { onlyRecords } from "./unsent-export";

/** True once saved; false when the person cancels the picker. */
export async function exportPlainNow(): Promise<boolean> {
  const phase = localController().getPhase();
  if (phase.phase !== "ready") throw new Error("sync-mode: no store open");
  const prepared = prepareLocalExport(
    phase.store.state,
    "json",
    deviceToday(),
    new Date().toISOString(),
  );
  const folder = await pickExportFolder();
  if (folder === null) return false;
  await saveExport(prepared, folder);
  return true;
}

/**
 * _Exporter ces modifications_: the unsent changes alone, in the plain
 * export's format (design §8.3). True once saved; false when cancelled.
 */
export async function exportUnsentNow(): Promise<boolean> {
  const c = localController();
  if (c.getPhase().phase !== "ready") {
    throw new Error("sync-mode: no store open");
  }
  const prepared = prepareLocalExport(
    onlyRecords(await c.unsentRecords()),
    "json",
    deviceToday(),
    new Date().toISOString(),
  );
  const folder = await pickExportFolder();
  if (folder === null) return false;
  await saveExport(prepared, folder);
  return true;
}
