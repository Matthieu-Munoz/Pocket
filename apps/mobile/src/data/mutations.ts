// What screens write (patterns.md § Offline, § Undo across the offline queue).
// Each call returns once the operation is queued and stored on the phone, then
// the queue is sent in the background if online. Nothing here waits for the
// server.
import type {
  Cents,
  CloseResponse,
  DueSkipRequest,
  DueValidateRequest,
  Id,
  IsoDate,
  LeftoverChoice,
  MonthKey,
  PendingTransfer,
  PlanMoveRequest,
  PlanMoveResponse,
  Reminders,
  ReopenResponse,
  TransactionUpsert,
} from "@pocket/shared";
import { dataStore } from "./device";
import { deviceToday } from "./today";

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

// Due items and moving money (plan 2026-12-09, Phase 3).

/**
 * _Valider_ a due item: queued (works offline) as a new transaction, which
 * counts for the item's month. Validating early dates it today: a
 * transaction is never in the future. Undo with `undoValidate`.
 */
export function validateDue(
  body: Omit<DueValidateRequest, "transactionId">,
): Promise<{ transactionId: Id; queuedOffline: boolean }> {
  const today = deviceToday();
  // ISO dates compare as strings: the earlier of the two.
  const [date = today] = [body.date, today].sort();
  return dataStore().validateDue({ ...body, date });
}

/** _Annuler_ after _Valider_: the delete rules of Phase 2 (unsent: nothing is ever sent). */
export function undoValidate(transactionId: Id): Promise<void> {
  return dataStore().deleteTransaction(transactionId);
}

/**
 * _Pas ce mois-ci_: queued (works offline). `previous` is the month's
 * override before the skip (null: none): pass it to `undoSkip`.
 */
export function skipDue(
  body: DueSkipRequest,
): Promise<{ previous: Cents | null; queuedOffline: boolean }> {
  return dataStore().skipDue(body);
}

/**
 * _Annuler_ after a skip: still only on the phone, it leaves the queue;
 * otherwise `PUT …/overrides/[month]` with `previous`, or `DELETE` when it
 * was null (online: rejects with the network `ApiError` offline).
 */
export function undoSkip(
  body: DueSkipRequest,
  previous: Cents | null,
): Promise<void> {
  return dataStore().undoSkip(body, previous);
}

/**
 * _Prendre sur une autre ligne_ (online only: offline it rejects with the
 * network `ApiError` and queues nothing; the sheet shows _Disponible en
 * ligne_). The new overrides show at once.
 */
export function moveMoneyOnline(
  body: PlanMoveRequest,
): Promise<PlanMoveResponse> {
  return dataStore().moveMoney(body);
}

/** _Annuler_ after a move: each touched override back as it was (online only). */
export function undoMove(
  previous: PlanMoveResponse["previous"],
): Promise<void> {
  return dataStore().undoMove(previous);
}

// Pots and pending transfers (Phase 4 plan, Decisions). A pot-paid expense
// goes through `saveTransaction`: the store gives it the id of its repay
// (`pendingTransferId`, kept across edits).

/**
 * _C’est fait_: queued (works offline) as a transfer from the pending row's
 * pot or account, dated `date` (today at the latest: a transaction is never
 * in the future). The row is done at once; undo with `undoTransferDone`.
 */
export function markTransferDone(
  pendingId: Id,
  date: IsoDate,
): Promise<{ transactionId: Id; queuedOffline: boolean }> {
  const today = deviceToday();
  return dataStore().markTransferDone(pendingId, date > today ? today : date);
}

/** _Annuler_ after _C’est fait_: its transfer is deleted (the delete rules of Phase 2), which reopens the row. */
export function undoTransferDone(transactionId: Id): Promise<void> {
  return dataStore().deleteTransaction(transactionId);
}

/** A pending transfer's amount (online only: offline it rejects with the network `ApiError`, _Disponible en ligne_). */
export function updatePendingOnline(
  id: Id,
  amount: Cents,
): Promise<PendingTransfer> {
  return dataStore().updatePending(id, amount);
}

/** _Supprimer_ on a pending transfer (online only); a pot payment's expense then counts in its month. */
export function deletePendingOnline(id: Id): Promise<PendingTransfer> {
  return dataStore().deletePending(id);
}

/** _Annuler_ after `deletePendingOnline` (online only). */
export function restorePendingOnline(id: Id): Promise<PendingTransfer> {
  return dataStore().restorePending(id);
}

/**
 * _Corriger le solde_ of an account, or of one of its pots: online through
 * the route (it sets _Vérifié le_; the same balance writes no adjustment,
 * `transactionId: null`); offline, the gap from the phone's balance is
 * queued as an adjustment dated today. The same balance offline rejects with
 * the network `ApiError` (_Disponible en ligne_).
 */
export function correctBalance(
  accountId: Id,
  balance: Cents,
  potId?: Id,
): Promise<{ transactionId: Id | null; queuedOffline: boolean }> {
  return dataStore().correctBalance({
    accountId,
    balance,
    ...(potId === undefined ? {} : { potId }),
    today: deviceToday(),
  });
}

// Month close (Phase 5 plan, Decisions: Offline). Online only: offline they
// reject with the network `ApiError` (_Disponible en ligne_, _Pas de
// connexion. La clôture se fera en ligne._) and send nothing. What is queued
// is sent first, so the close counts it.

/** _Clôturer [mois]_: the answer (close, carries, pending transfer) is in the cache at once. */
export function closeMonth(
  month: MonthKey,
  leftoverChoice: LeftoverChoice | null,
): Promise<CloseResponse> {
  return dataStore().closeMonth(month, { leftoverChoice });
}

/** _Rouvrir_: the close's carries, undone transfer, skips and archives leave the cache at once. */
export function reopenMonth(month: MonthKey): Promise<ReopenResponse> {
  return dataStore().reopenMonth(month);
}

// Habits (Phase 6 plan, Decisions). Queued: they work offline and show at
// once. The check-in's chips give a line through `assignLine`.

/** _Terminer_ on the check-in of the week holding `day`. */
export function markCheckInDone(
  day: IsoDate,
): Promise<{ queuedOffline: boolean }> {
  return dataStore().markCheckInDone(day);
}

/** A reminders change in _Réglages_ (only the fields that changed). */
export function setReminders(
  patch: Partial<Reminders>,
): Promise<{ queuedOffline: boolean }> {
  return dataStore().setReminders(patch);
}

/** A suggestion chip (or _Autre…_'s pick) on a hors plan expense: it gets the line, keeping its name and emoji. */
export function assignLine(
  id: Id,
  lineId: Id,
): Promise<{ previous: TransactionUpsert; queuedOffline: boolean }> {
  return dataStore().assignLine(id, lineId);
}

/** _Annuler_ after `assignLine`. */
export function undoAssign(id: Id, previous: TransactionUpsert): Promise<void> {
  return dataStore().undoAssign(id, previous);
}
