// Settings and reminders (the service `settings.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const settingsCommands: CommandHandlers<"settings.patch"> = {
  "settings.patch": notImplemented,
};
