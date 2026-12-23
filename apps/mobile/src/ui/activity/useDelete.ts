// Deleting an operation (patterns § Deleting): it goes at once, no dialog,
// and the snackbar _Dépense supprimée_ (or _Opération supprimée_) offers
// _Annuler_. A second delete replaces the snackbar.
//
// Both are commands on the phone's local store (local-first, Task RMT1),
// offline too. A refusal (the row is gone already) is reported (`settle`:
// the error log) and handled: no snackbar.
import type { Transaction } from "@pocket/shared";
import { useCallback } from "react";
import { writes } from "../home/writes";
import { settle } from "../settle";
import { useSnackbar } from "../system/snackbar";
import { ACTIVITY_COPY as C } from "./copy";
import { deletedMessage } from "./detail";

export function useDelete(): (tx: Transaction, restore?: () => void) => void {
  const snackbar = useSnackbar();
  return useCallback(
    (tx: Transaction, restore?: () => void) => {
      settle(writes.deleteTransaction(tx.id), {
        failed: () => restore?.(),
        done: () =>
          snackbar.show({
            message: deletedMessage(tx),
            action: {
              label: C.undo,
              // Under another screen the swiped row waits, put away, for the
              // list to show again: it is the one that comes back.
              onPress: () =>
                settle(writes.undoDelete(tx.id), { done: () => restore?.() }),
            },
          }),
      });
    },
    [snackbar],
  );
}
