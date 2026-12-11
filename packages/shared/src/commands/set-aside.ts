// Provision, a set-aside (the service `lines.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const setAsideCommands: CommandHandlers<"setAside.create"> = {
  "setAside.create": notImplemented,
};
