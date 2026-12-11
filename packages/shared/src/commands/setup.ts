// Setup's step (the service `setup.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const setupCommands: CommandHandlers<"setup.patch"> = {
  "setup.patch": notImplemented,
};
