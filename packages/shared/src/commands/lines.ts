// Lines (the service `lines.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const lineCommands: CommandHandlers<
  | "line.create"
  | "line.patch"
  | "line.delete"
  | "line.archive"
  | "line.unarchive"
> = {
  "line.create": notImplemented,
  "line.patch": notImplemented,
  "line.delete": notImplemented,
  "line.archive": notImplemented,
  "line.unarchive": notImplemented,
};
