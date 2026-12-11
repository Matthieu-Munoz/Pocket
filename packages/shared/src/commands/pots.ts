// Pots (the service `pots.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const potCommands: CommandHandlers<
  "pot.create" | "pot.patch" | "pot.archive" | "pot.unarchive"
> = {
  "pot.create": notImplemented,
  "pot.patch": notImplemented,
  "pot.archive": notImplemented,
  "pot.unarchive": notImplemented,
};
