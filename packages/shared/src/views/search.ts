// Activity's list and search, with the server's accent folding (the
// service `transactions.ts`, listTransactions). Stub until Task P3.
import type {
  TransactionsListQuery,
  TransactionsListResponse,
} from "../api/transactions";
import type { LocalState } from "../local/types";

export function searchTransactions(
  _state: LocalState,
  _query: TransactionsListQuery,
): TransactionsListResponse {
  throw new Error("not implemented");
}
