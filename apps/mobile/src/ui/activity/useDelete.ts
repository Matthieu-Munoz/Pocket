// Deleting an operation (patterns § Deleting, § Undo across the offline
// queue): it goes at once, no dialog, and the snackbar _Dépense supprimée_
// (or _Opération supprimée_) offers _Annuler_. A second delete replaces the
// snackbar, and the queue ends the first one's undo (R2).
//
// Both calls only write the phone's queue, which nothing in 09-content has a
// failure message for; a rejection is reported (`settle`: the error log)
// and handled: no snackbar, and a hidden fetched row comes back.
import type { Transaction } from "@pocket/shared";
import { useCallback } from "react";
import { deleteTransaction, undoDelete } from "@/data/mutations";
import { settle } from "../settle";
import { useSnackbar } from "../system/snackbar";
import { ACTIVITY_COPY as C } from "./copy";
import { deletedMessage } from "./detail";
import { fetchedTransaction, hiddenFetched } from "./useOlderMonth";

/**
 * A row fetched from a month older than the cache leaves that month's list
 * through `hiddenFetched` (shared by the list and the transaction screen);
 * the cache's rows leave through the queue.
 */
export function useDelete(): (tx: Transaction) => void {
  const snackbar = useSnackbar();
  return useCallback(
    (tx: Transaction) => {
      const fetched = fetchedTransaction(tx.id) !== undefined;
      if (fetched) hiddenFetched.add(tx.id);
      settle(deleteTransaction(tx.id), {
        done: () =>
          snackbar.show({
            message: deletedMessage(tx),
            action: {
              label: C.undo,
              onPress: () => {
                if (fetched) hiddenFetched.remove(tx.id);
                settle(undoDelete(tx.id));
              },
            },
          }),
        // Not queued: the row comes back.
        failed: () => {
          if (fetched) hiddenFetched.remove(tx.id);
        },
      });
    },
    [snackbar],
  );
}
