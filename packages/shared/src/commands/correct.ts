// Correcting a balance (the service `correct.ts`). Stub until Task L2.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const correctCommands: CommandHandlers<"account.correct"> = {
  "account.correct": notImplemented,
};
