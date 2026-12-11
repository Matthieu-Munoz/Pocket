// Automatic entries, materialized (design §5.3; the service `automatic.ts`). Stub until Task L2.

import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";
import type { CommandHandlers, RecordWrite } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const automaticCommands: CommandHandlers<"automatic.materialize"> = {
  "automatic.materialize": notImplemented,
};

/** The automatic entries due by `today` and not yet written, live or deleted: deterministic ids, zero clock. */
export function materializeAutomatic(
  _state: LocalState,
  _today: IsoDate,
): RecordWrite[] {
  throw new Error("not implemented");
}
