// A line's month overrides (the service `lines.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const overrideCommands: CommandHandlers<
  "lineOverride.put" | "lineOverride.delete"
> = {
  "lineOverride.put": notImplemented,
  "lineOverride.delete": notImplemented,
};
