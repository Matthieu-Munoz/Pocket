// The legacy server's export as records (the first-run migration). Stub until Task P4.

import type { ExportJson } from "../api/export";
import type { CommandContext, CommandHandlers, RecordWrite } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const importCommands: CommandHandlers<"legacy.import"> = {
  "legacy.import": notImplemented,
};

/** Every row of a legacy export as records: ids kept, `lateChangesIn` reconstructed. */
export function importLegacy(
  _json: ExportJson,
  _ctx: CommandContext,
): RecordWrite[] {
  throw new Error("not implemented");
}
