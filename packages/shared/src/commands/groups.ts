// Groups (the service `groups.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const groupCommands: CommandHandlers<
  | "group.create"
  | "group.patch"
  | "group.archive"
  | "group.unarchive"
  | "group.delete"
> = {
  "group.create": notImplemented,
  "group.patch": notImplemented,
  "group.archive": notImplemented,
  "group.unarchive": notImplemented,
  "group.delete": notImplemented,
};
