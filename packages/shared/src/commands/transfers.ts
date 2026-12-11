// Pending transfers (the service `transfers.ts`). Stub until Task L2.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const transferCommands: CommandHandlers<
  "transfer.done" | "transfer.update" | "transfer.delete" | "transfer.restore"
> = {
  "transfer.done": notImplemented,
  "transfer.update": notImplemented,
  "transfer.delete": notImplemented,
  "transfer.restore": notImplemented,
};
