// Prendre sur une autre ligne (the service `move.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const moveCommands: CommandHandlers<"plan.move"> = {
  "plan.move": notImplemented,
};
