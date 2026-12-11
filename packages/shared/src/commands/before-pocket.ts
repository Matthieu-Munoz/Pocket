// Setup step 6, before Pocket (the service `before-pocket.ts`). Stub until Task L2.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const beforePocketCommands: CommandHandlers<"beforePocket.set"> = {
  "beforePocket.set": notImplemented,
};
