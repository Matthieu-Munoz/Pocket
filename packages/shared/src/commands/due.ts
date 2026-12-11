// Due items: Valider and Pas ce mois-ci (the service `due.ts`). Stub until Task L1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const dueCommands: CommandHandlers<"due.validate" | "due.skip"> = {
  "due.validate": notImplemented,
  "due.skip": notImplemented,
};
