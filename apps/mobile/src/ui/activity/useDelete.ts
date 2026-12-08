// Deleting an operation (patterns § Deleting, § Undo across the offline
// queue): it goes at once, no dialog, and the snackbar _Dépense supprimée_
// (or _Opération supprimée_) offers _Annuler_. A second delete replaces the
// snackbar, and the queue ends the first one's undo (R2).
//
// Both calls only write the phone's queue, which nothing in 09-content has a
// failure message for; a rejection is left unhandled so it reaches the error
// reporter rather than being swallowed.
import type { Transaction } from "@pocket/shared";
import { useCallback } from "react";
import { deleteTransaction, undoDelete } from "@/data/mutations";
import { useSnackbar } from "../system/snackbar";
import { ACTIVITY_COPY as C } from "./copy";
import { deletedMessage } from "./detail";

/**
 * `hide` / `show`: for rows that aren't in the phone's cache (a fetched older
 * month), which the queue can't take out of the list itself.
 */
export function useDelete(local?: {
  hide: (tx: Transaction) => void;
  show: (tx: Transaction) => void;
}): (tx: Transaction) => void {
  const snackbar = useSnackbar();
  return useCallback(
    (tx: Transaction) => {
      local?.hide(tx);
      void deleteTransaction(tx.id).then(() =>
        snackbar.show({
          message: deletedMessage(tx),
          action: {
            label: C.undo,
            onPress: () => {
              local?.show(tx);
              void undoDelete(tx.id);
            },
          },
        }),
      );
    },
    [snackbar, local],
  );
}
