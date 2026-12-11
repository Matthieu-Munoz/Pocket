// Terminer, the weekly check-in (the service `checkin.ts`). Stub until Task P5.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const checkInCommands: CommandHandlers<"checkIn.done"> = {
  "checkIn.done": notImplemented,
};
