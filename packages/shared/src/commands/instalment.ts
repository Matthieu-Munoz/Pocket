// Paiement en plusieurs fois (the service `lines.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const instalmentCommands: CommandHandlers<"instalment.create"> = {
  "instalment.create": notImplemented,
};
