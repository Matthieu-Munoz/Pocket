// The month's start day (the service `settings.ts`, setStartDay). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const startDayCommands: CommandHandlers<"settings.startDay"> = {
  "settings.startDay": notImplemented,
};
