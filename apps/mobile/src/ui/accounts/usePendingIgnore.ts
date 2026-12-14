// _Ignorer_ on a pending row, its swipe and its custom action (owner round 2,
// item 9; pocket-components § Pending transfer row): the money is simply not
// moved. It is the detail's _Supprimer_, the same delete (`transfer.delete`,
// whose undo is `transfer.restore`), a command on the local store that works
// offline (local-first plan, Task RMP1). The snackbar says what the dismiss
// leaves (per kind) with _Annuler_. No haptic
// of its own: the swipe's crossing is the delete's (Activity's `SwipeAction`);
// `CONFIRM` stays for _C’est fait_.
//
// A refused delete keeps the row: `generation(id)` changes, so a row the
// swipe had collapsed is drawn again (its key).
import type { Id } from "@pocket/shared";
import { useCallback, useState } from "react";
import { ACTIVITY_COPY } from "../activity/copy";
import { localApi } from "../plan/pocket-store";
import { writeErrorMessage } from "../plan/useOnline";
import { settle } from "../settle";
import { useSnackbar } from "../system/snackbar";
import type { PendingItem } from "./comptes-model";

export function usePendingIgnore(): {
  ignore: (item: PendingItem) => void;
  /** Part of a pending row's key: a refused dismiss draws the row afresh. */
  generation: (id: Id) => number;
} {
  const snackbar = useSnackbar();
  const [refused, setRefused] = useState<Readonly<Record<Id, number>>>({});

  const ignore = useCallback(
    (item: PendingItem) => {
      const { id, view } = item;
      settle(localApi.transfersDelete({ params: { id } }), {
        done: () =>
          snackbar.show({
            message: view.ignoredMessage,
            action: {
              label: ACTIVITY_COPY.undo,
              onPress: () =>
                settle(localApi.transfersRestore({ params: { id } }), {
                  failed: (e) =>
                    snackbar.show({ message: writeErrorMessage(e) }),
                }),
            },
          }),
        failed: (e) => {
          setRefused((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }));
          snackbar.show({ message: writeErrorMessage(e) });
        },
      });
    },
    [snackbar],
  );

  const generation = useCallback((id: Id) => refused[id] ?? 0, [refused]);
  return { ignore, generation };
}
