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

export function useDelete(): (tx: Transaction) => void {
  // `show` alone never changes; the rest does each time a snackbar comes or
  // goes, which would draw every row again.
  const { show } = useSnackbar();
  return useCallback(
    (tx: Transaction) => {
      settle(writes.deleteTransaction(tx.id), {
        done: () =>
          show({
            message: deletedMessage(tx),
            action: {
              label: C.undo,
              onPress: () => settle(writes.undoDelete(tx.id)),
            },
          }),
      });
    },
    [show],
  );
}
