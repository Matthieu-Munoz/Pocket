// What screens write (patterns.md § Offline, § Undo across the offline queue).
// Each call returns once the operation is queued and stored on the phone, then
// the queue is sent in the background if online. Nothing here waits for the
// server.
import type { Id, TransactionUpsert } from "@pocket/shared";
import { dataStore } from "./device";

/**
 * Create or edit (the id is the client's, `newId()` for a new one). Throws an
 * `ApiError` `invalid` with the French message when the body breaks the
 * contract; nothing is queued then. `queuedOffline`: the phone is offline, so
 * the first such save shows _Enregistrée sur le téléphone. Envoi dès que
 * possible._
 */
export function saveTransaction(
  id: Id,
  body: TransactionUpsert,
): Promise<{ queuedOffline: boolean }> {
  return dataStore().saveTransaction(id, body);
}

/** Soft delete; the row shows `deletedAt` at once (the snackbar offers _Annuler_). */
export function deleteTransaction(id: Id): Promise<void> {
  return dataStore().deleteTransaction(id);
}

/**
 * _Annuler_: created offline and never sent → the create comes back and
 * nothing is ever sent; delete still queued → it is dropped; delete sent →
 * a restore is queued.
 */
export function undoDelete(id: Id): Promise<void> {
  return dataStore().undoDelete(id);
}

/** _Réessayer_ on a failed transaction: its rejected operations go again. */
export function retryFailed(id: Id): Promise<void> {
  return dataStore().retryFailed(id);
}

/**
 * _Réessayer_ when the sync status has `storageTrouble`: read and store the
 * queue again (works offline), then send if online.
 */
export function retryStorage(): Promise<void> {
  return dataStore().retryStorage();
}

/** Drop the rejected operations of a transaction: it goes back to the server's version (or away, if it never got there). */
export function discardFailed(id: Id): Promise<void> {
  return dataStore().discardFailed(id);
}
