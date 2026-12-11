// Close and reopen, one write set each (design §7.5; the service `close.ts`). Stub until Task P2.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const closeCommands: CommandHandlers<"month.close" | "month.reopen"> = {
  "month.close": notImplemented,
  "month.reopen": notImplemented,
};
