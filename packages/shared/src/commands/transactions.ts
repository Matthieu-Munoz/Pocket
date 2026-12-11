// Transactions: upsert, delete, restore (the service `transactions.ts`). Stub until Task L1.
import type { CommandHandlers } from "./types";

const notImplemented = (): never => {
  throw new Error("not implemented");
};

export const transactionCommands: CommandHandlers<
  "transaction.upsert" | "transaction.delete" | "transaction.restore"
> = {
  "transaction.upsert": notImplemented,
  "transaction.delete": notImplemented,
  "transaction.restore": notImplemented,
};
