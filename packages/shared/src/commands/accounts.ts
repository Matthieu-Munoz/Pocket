// Accounts (the service `accounts.ts`). Stub until Task P1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const accountCommands: CommandHandlers<
  "account.create" | "account.patch" | "account.archive" | "account.unarchive"
> = {
  "account.create": notImplemented,
  "account.patch": notImplemented,
  "account.archive": notImplemented,
  "account.unarchive": notImplemented,
};
